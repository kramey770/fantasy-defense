import { createHash } from 'node:crypto'
import { unstable_cache } from 'next/cache'
import { NextResponse } from 'next/server'
import {
  buildNflMatchups,
  getDefensivePositionGroup,
  sumDefensiveStats,
  type NflScheduleGame,
  type WeeklyDefensivePerformance,
} from '@/lib/league/matchups'
import type { DefensivePositionGroup, DefensiveStats, NflPlayer, WeeklyPlayerStats } from '@/lib/league/types'
import {
  emptyDefensiveStats,
  fetchSportsDataIO,
  mapSportsDataIOHeadshots,
  mapSportsDataIODefensiveStats,
  mapSportsDataIOPlayer,
  sportsDataNumber,
  sportsDataText,
  type SportsDataIOHeadshot,
  type SportsDataIORecord,
} from '@/lib/sportsdataio'

export const revalidate = 21600

type PlayerSeasonStats = {
  stats: DefensiveStats
  weeklyStats: Map<number, WeeklyPlayerStats>
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown SportsDataIO error'
}

async function fetchCachedSportsDataIOHeadshots(apiKey: string, playerIds: string[]) {
  const loadHeadshots = unstable_cache(async (ids: string[]): Promise<Record<string, SportsDataIOHeadshot>> => {
    const records = await fetchSportsDataIO('headshots/json/Headshots', apiKey, 0)
    const wantedIds = new Set(ids)
    const result: Record<string, SportsDataIOHeadshot> = {}
    for (const [playerId, headshot] of mapSportsDataIOHeadshots(records)) {
      if (wantedIds.has(playerId) && (headshot.preferred || headshot.withBackground || headshot.noBackground)) {
        result[playerId] = headshot
      }
    }
    return result
  }, [
    'sportsdataio-nfl-player-headshots-v1',
    createHash('sha256').update(apiKey).digest('hex'),
  ], { revalidate: 86400 })

  return new Map(Object.entries(await loadHeadshots([...new Set(playerIds)].sort())))
}

function isPlayed(record: SportsDataIORecord) {
  return record.Played !== false && record.Played !== 0 && record.Played !== '0' && record.Played !== 'false'
}

function buildPlayerStats(records: SportsDataIORecord[]) {
  const byPlayerId = new Map<string, PlayerSeasonStats>()
  const performances: WeeklyDefensivePerformance[] = []
  let statsThroughWeek = 0

  for (const record of records) {
    const playerId = sportsDataText(record, 'PlayerID')
    const week = sportsDataNumber(record.Week)
    if (!playerId || week === null || !Number.isInteger(week) || !isPlayed(record)) continue
    const stats = mapSportsDataIODefensiveStats(record)
    statsThroughWeek = Math.max(statsThroughWeek, week)

    const current = byPlayerId.get(playerId) ?? {
      stats: emptyDefensiveStats(),
      weeklyStats: new Map<number, WeeklyPlayerStats>(),
    }
    current.stats = sumDefensiveStats(current.stats, stats)
    const existingWeek = current.weeklyStats.get(week)
    current.weeklyStats.set(week, {
      week,
      opponent: sportsDataText(record, 'Opponent'),
      stats: existingWeek ? sumDefensiveStats(existingWeek.stats, stats) : stats,
    })
    byPlayerId.set(playerId, current)

    const position = sportsDataText(record, 'Position')
    const group: DefensivePositionGroup | null = getDefensivePositionGroup(position ?? undefined)
    const gameId = sportsDataText(record, 'GameKey', 'GameID')
    const team = sportsDataText(record, 'Team')
    if (group && gameId && team) performances.push({ gameId, team, group, stats })
  }

  return { byPlayerId, performances, statsThroughWeek: statsThroughWeek || null }
}

function mapSchedule(records: SportsDataIORecord[], season: number): NflScheduleGame[] {
  return records.flatMap((record): NflScheduleGame[] => {
    const gameId = sportsDataText(record, 'GameKey', 'GameID')
    const week = sportsDataNumber(record.Week)
    const homeTeam = sportsDataText(record, 'HomeTeam')
    const awayTeam = sportsDataText(record, 'AwayTeam')
    if (!gameId || week === null || !Number.isInteger(week) || !homeTeam || !awayTeam) return []
    return [{
      gameId,
      season,
      seasonType: 'REG',
      week,
      homeTeam,
      awayTeam,
      homeScore: sportsDataNumber(record.HomeScore),
      awayScore: sportsDataNumber(record.AwayScore),
    }]
  })
}

function getStatsWeekLimit(records: SportsDataIORecord[], scheduleMaxWeek: number): number {
  const latestScoredWeek = records.flatMap((record) => {
    const week = sportsDataNumber(record.Week)
    const homeScore = sportsDataNumber(record.HomeScore)
    const awayScore = sportsDataNumber(record.AwayScore)
    return week !== null && (homeScore !== null || awayScore !== null) ? [week] : []
  }).reduce((latest, week) => Math.max(latest, week), 0)
  return latestScoredWeek || Math.min(scheduleMaxWeek, 1)
}

export async function GET() {
  const apiKey = process.env.SPORTSDATAIO_API_KEY?.trim()
  if (!apiKey) {
    return NextResponse.json({
      error: 'SportsDataIO is not configured. Set SPORTSDATAIO_API_KEY in the server environment.',
    }, { status: 503 })
  }

  const season = 2026
  try {
    const [playersResult, scheduleResult] = await Promise.allSettled([
      fetchSportsDataIO('scores/json/PlayersByAvailable', apiKey, 86400),
      fetchSportsDataIO(`scores/json/Schedules/${season}REG`, apiKey, 21600),
    ])
    if (playersResult.status === 'rejected') throw playersResult.reason

    const schedule = scheduleResult.status === 'fulfilled' ? mapSchedule(scheduleResult.value, season) : null
    const scheduleError = scheduleResult.status === 'rejected' ? errorMessage(scheduleResult.reason) : null
    if (scheduleError) console.error('Failed to load SportsDataIO NFL schedule:', scheduleError)

    const scheduleMaxWeek = schedule?.reduce((latest, game) => Math.max(latest, game.week), 0) ?? 1
    const statsWeekLimit = getStatsWeekLimit(
      scheduleResult.status === 'fulfilled' ? scheduleResult.value : [],
      scheduleMaxWeek,
    )
    const playerIds = [...new Set(playersResult.value.flatMap((record) => {
      const id = sportsDataText(record, 'PlayerID')
      const position = sportsDataText(record, 'Position')
      return id && getDefensivePositionGroup(position ?? undefined) ? [id] : []
    }))].sort()
    const [headshotsResult, statsResults] = await Promise.all([
      Promise.allSettled([fetchCachedSportsDataIOHeadshots(apiKey, playerIds)]).then(([result]) => result),
      Promise.allSettled(
        Array.from({ length: statsWeekLimit }, (_, index) =>
          fetchSportsDataIO(`stats/json/PlayerGameStatsByWeek/${season}REG/${index + 1}`, apiKey, 21600),
        ),
      ),
    ])
    const headshotsByPlayerId: Map<string, SportsDataIOHeadshot> = headshotsResult.status === 'fulfilled'
      ? headshotsResult.value
      : new Map()
    if (headshotsResult.status === 'rejected') {
      console.error('Failed to load SportsDataIO NFL headshots; using player-feed image URLs when available:', errorMessage(headshotsResult.reason))
    } else if (headshotsByPlayerId.size < playerIds.length) {
      console.error(`SportsDataIO NFL headshots contained no usable image URLs for ${playerIds.length - headshotsByPlayerId.size} defensive players; using player-feed image URLs when available.`)
    }
    const weeklyStats = statsResults.flatMap((result) => result.status === 'fulfilled' ? result.value : [])
    const statsFailures = statsResults.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
    const statsError = statsFailures.length === statsResults.length && statsResults.length
      ? errorMessage(statsFailures[0].reason)
      : statsFailures.length
        ? `${statsFailures.length} NFL stats week request(s) failed; available weeks were retained.`
        : null
    if (statsError) console.error('Failed to load SportsDataIO weekly NFL stats:', statsError)
    const statsData = statsResults.length ? buildPlayerStats(weeklyStats) : null

    const players: NflPlayer[] = playersResult.value.flatMap((record) => {
      const id = sportsDataText(record, 'PlayerID')
      const playerStats = id ? statsData?.byPlayerId.get(id) : undefined
      const weeklyStats = playerStats
        ? [...playerStats.weeklyStats.values()].sort((a, b) => b.week - a.week)
        : []
      const player = mapSportsDataIOPlayer(record, playerStats?.stats, weeklyStats, id ? headshotsByPlayerId.get(id) : null)
      return player ? [player] : []
    }).sort((a, b) => a.name.localeCompare(b.name))

    const matchups = schedule ? buildNflMatchups(schedule, statsData?.performances ?? [], season) : null
    const matchupError = scheduleError
      ?? (schedule?.length ? null : 'No regular-season NFL schedule is available.')
      ?? (matchups?.week === null ? 'No upcoming NFL week is available.' : null)
    const responseMatchups = matchups ?? { week: null, teams: {} }
    const statsThroughWeek = statsData?.statsThroughWeek ?? null
    const statsThrough = statsThroughWeek ? `Through NFL week ${statsThroughWeek}` : 'No regular-season stats released yet'

    return NextResponse.json({
      season,
      statsThrough,
      statsThroughWeek,
      statsError,
      matchupError,
      matchups: responseMatchups,
      players,
    }, {
      headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' },
    })
  } catch (error) {
    return NextResponse.json({
      error: 'SportsDataIO NFL player data is temporarily unavailable.',
      detail: errorMessage(error),
    }, { status: 502 })
  }
}
