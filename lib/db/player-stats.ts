import 'server-only'
import { and, desc, eq, sql } from 'drizzle-orm'
import { getDefensivePositionGroup } from '@/lib/league/matchups'
import type { PlayerGameStatLine } from '@/lib/league/types'
import { mapSportsDataIOPlayerGameStatLine, sportsDataText, type SportsDataIORecord } from '@/lib/sportsdataio'
import { db, isLeagueDbConfigured } from './index'
import { playerGameStats, playerStatsWeekSyncs } from './schema'

export type PlayerStatsWeekPayload = {
  season: number
  week: number
  records: SportsDataIORecord[]
}

export async function getSyncedPlayerStatsWeeks(season: number) {
  if (!isLeagueDbConfigured) return []
  const rows = await db.select({ week: playerStatsWeekSyncs.week })
    .from(playerStatsWeekSyncs)
    .where(and(eq(playerStatsWeekSyncs.season, season), eq(playerStatsWeekSyncs.seasonType, 'REG')))
  return rows.map(({ week }) => week)
}

export async function getPlayerGameStats(playerId: string, season: number, week?: number) {
  if (!isLeagueDbConfigured) return []
  const conditions = [
    eq(playerGameStats.sportsDataPlayerId, playerId),
    eq(playerGameStats.season, season),
    eq(playerGameStats.seasonType, 'REG'),
  ]
  if (week !== undefined) conditions.push(eq(playerGameStats.week, week))
  return db.select().from(playerGameStats)
    .where(and(...conditions))
    .orderBy(desc(playerGameStats.week), desc(playerGameStats.gameDate))
}

export async function getAvailablePlayerStatsSeasons() {
  if (!isLeagueDbConfigured) return []
  const rows = await db.select({ season: playerStatsWeekSyncs.season })
    .from(playerStatsWeekSyncs)
    .groupBy(playerStatsWeekSyncs.season)
    .orderBy(desc(playerStatsWeekSyncs.season))
  return rows.map(({ season }) => season)
}

export async function syncPlayerStatsWeeks(weeks: PlayerStatsWeekPayload[]) {
  if (!isLeagueDbConfigured || !weeks.length) return
  const syncedAt = new Date()

  for (const { season, week, records } of weeks) {
    const lines = records.flatMap((record): PlayerGameStatLine[] => {
      const line = mapSportsDataIOPlayerGameStatLine(record, season)
      const position = sportsDataText(record, 'Position')
      return line?.played && getDefensivePositionGroup(position ?? undefined) ? [line] : []
    })

    for (let offset = 0; offset < lines.length; offset += 250) {
      const batch = lines.slice(offset, offset + 250)
      await db.insert(playerGameStats).values(batch.map((line) => ({
        sportsDataPlayerId: line.playerId,
        season: line.season,
        seasonType: 'REG',
        gameId: line.gameId,
        week: line.week,
        gameDate: line.gameDate?.slice(0, 10) ?? null,
        opponent: line.opponent,
        played: line.played,
        providerUpdatedAt: line.providerUpdatedAt,
        stats: line.stats,
        updatedAt: syncedAt,
      }))).onConflictDoUpdate({
        target: [
          playerGameStats.sportsDataPlayerId,
          playerGameStats.season,
          playerGameStats.seasonType,
          playerGameStats.gameId,
        ],
        set: {
          week: sql`excluded.week`,
          gameDate: sql`excluded.game_date`,
          opponent: sql`excluded.opponent`,
          played: sql`excluded.played`,
          providerUpdatedAt: sql`excluded.provider_updated_at`,
          stats: sql`excluded.stats`,
          updatedAt: syncedAt,
        },
      })
    }

    await db.insert(playerStatsWeekSyncs).values({
      season,
      seasonType: 'REG',
      week,
      recordCount: records.length,
      lineCount: lines.length,
      syncedAt,
    }).onConflictDoUpdate({
      target: [playerStatsWeekSyncs.season, playerStatsWeekSyncs.seasonType, playerStatsWeekSyncs.week],
      set: {
        recordCount: records.length,
        lineCount: lines.length,
        syncedAt,
      },
    })
  }
}
