import { NextResponse } from 'next/server'
import { emptyDefensiveStats, fetchSportsDataIO } from '@/lib/sportsdataio'
import { sumDefensiveStats } from '@/lib/league/matchups'
import { IDP_SCORING_RULES } from '@/lib/league/scoring'
import { hasPostgresError } from '@/lib/db/errors'
import {
  getAvailablePlayerStatsSeasons,
  getPlayerGameStats,
  getSyncedPlayerStatsWeeks,
  syncPlayerStatsWeeks,
} from '@/lib/db/player-stats'
import { isLeagueDbConfigured } from '@/lib/db'

export const dynamic = 'force-dynamic'

const REGULAR_SEASON_WEEKS = 18

type RouteContext = { params: Promise<{ playerId: string }> }

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to load player stats.'
}

export async function GET(request: Request, { params }: RouteContext) {
  const { playerId } = await params
  const search = new URL(request.url).searchParams
  const season = Number(search.get('season'))
  const rawWeek = search.get('week')
  const week = rawWeek === null ? undefined : Number(rawWeek)
  const currentSeason = new Date().getFullYear()

  if (!playerId || !Number.isInteger(season) || season < currentSeason - 1 || season > currentSeason) {
    return NextResponse.json({ error: 'Choose the current or previous regular season.' }, { status: 400 })
  }
  if (week !== undefined && (!Number.isInteger(week) || week < 1 || week > REGULAR_SEASON_WEEKS)) {
    return NextResponse.json({ error: 'Week must be between 1 and 18.' }, { status: 400 })
  }
  if (!isLeagueDbConfigured) {
    return NextResponse.json({ error: 'Player history requires the stats archive database.' }, { status: 503 })
  }
  const apiKey = process.env.SPORTSDATAIO_API_KEY?.trim()
  if (!apiKey) {
    return NextResponse.json({ error: 'SportsDataIO is not configured.' }, { status: 503 })
  }

  try {
    const syncedWeeks = new Set(await getSyncedPlayerStatsWeeks(season))
    const missingWeeks = Array.from({ length: REGULAR_SEASON_WEEKS }, (_, index) => index + 1)
      .filter((requestedWeek) => !syncedWeeks.has(requestedWeek))
    let failedWeeks = 0

    if (missingWeeks.length) {
      const firstWeek = missingWeeks[0]
      const firstResult = await Promise.allSettled([
        fetchSportsDataIO(`stats/json/PlayerGameStatsByWeek/${season}REG/${firstWeek}`, apiKey, 0),
      ])
      if (firstResult[0].status === 'rejected') {
        return NextResponse.json({
          error: errorMessage(firstResult[0].reason),
          availableSeasons: await getAvailablePlayerStatsSeasons(),
        }, { status: 502 })
      }

      const weeks = [{ season, week: firstWeek, records: firstResult[0].value }]
      const remainingWeeks = missingWeeks.slice(1)
      const remainingResults = await Promise.allSettled(remainingWeeks.map((requestedWeek) =>
        fetchSportsDataIO(`stats/json/PlayerGameStatsByWeek/${season}REG/${requestedWeek}`, apiKey, 0),
      ))
      failedWeeks = remainingResults.filter((result) => result.status === 'rejected').length
      weeks.push(...remainingResults.flatMap((result, index) => result.status === 'fulfilled'
        ? [{ season, week: remainingWeeks[index], records: result.value }]
        : []))
      await syncPlayerStatsWeeks(weeks)
    }

    const allRows = await getPlayerGameStats(playerId, season)
    const selectedRows = week === undefined ? allRows : allRows.filter((row) => row.week === week)
    const stats = allRows.reduce((total, row) => sumDefensiveStats(total, row.stats), emptyDefensiveStats())
    const statAvailability = Object.fromEntries(Object.keys(stats).map((key) => {
      const rule = IDP_SCORING_RULES.find((candidate) => candidate.key === key)
      return [key, key === 'games' || key === 'defensiveSnaps' ? 'AVAILABLE' : rule?.availability ?? 'UNAVAILABLE']
    }))
    const weeklyStats = selectedRows.map((row) => ({
      gameId: row.gameId,
      week: row.week,
      gameDate: row.gameDate,
      opponent: row.opponent,
      played: row.played,
      stats: row.stats,
    }))
    const statsThroughWeek = allRows.reduce((latest, row) => Math.max(latest, row.week), 0) || null

    return NextResponse.json({
      season,
      week: week ?? null,
      stats,
      statAvailability,
      weeklyStats,
      statsThroughWeek,
      statsError: failedWeeks ? `${failedWeeks} regular-season week request(s) failed; available weeks were retained.` : null,
      availableSeasons: await getAvailablePlayerStatsSeasons(),
      availableWeeks: [...new Set(allRows.map((row) => row.week))].sort((left, right) => left - right),
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (hasPostgresError(error, '42P01')) {
      return NextResponse.json({ error: 'Apply database migration 0010_player_game_stats.sql to enable player history.' }, { status: 503 })
    }
    return NextResponse.json({ error: 'Player stats history could not be loaded.' }, { status: 503 })
  }
}
