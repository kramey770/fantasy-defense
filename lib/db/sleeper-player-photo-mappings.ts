import { and, eq, inArray, sql } from 'drizzle-orm'
import type { SleeperPlayerPhotoMapping } from '@/lib/sleeper-player-images'
import { hasPostgresError } from './errors'
import { db, isLeagueDbConfigured } from './index'
import { sleeperPlayerPhotoMappings } from './schema'

export type StoredSleeperPlayerPhotoMapping = typeof sleeperPlayerPhotoMappings.$inferSelect

export function describeSleeperPhotoMappingError(error: unknown) {
  if (hasPostgresError(error, '42P01', 'sleeper_player_photo_mappings')) {
    return 'The player-photo mapping table is missing; apply migration 0008_sleeper_player_photo_mappings.sql.'
  }
  for (const code of ['23505', '08000', '08003', '08006', '08001', '28P01', 'ECONNREFUSED', 'ETIMEDOUT']) {
    if (hasPostgresError(error, code)) return `PostgreSQL error ${code}.`
  }
  return error instanceof Error ? `Database operation failed (${error.name}).` : 'Unknown database error.'
}

export async function loadSleeperPlayerPhotoMappings(sportsDataPlayerIds: string[]) {
  if (!isLeagueDbConfigured || !sportsDataPlayerIds.length) return new Map<string, StoredSleeperPlayerPhotoMapping>()
  const rows = await db.select().from(sleeperPlayerPhotoMappings).where(
    inArray(sleeperPlayerPhotoMappings.sportsDataPlayerId, sportsDataPlayerIds),
  )
  return new Map<string, StoredSleeperPlayerPhotoMapping>(rows.map((row) => [row.sportsDataPlayerId, row]))
}

export async function syncSleeperPlayerPhotoMappings(mappings: SleeperPlayerPhotoMapping[]) {
  if (!isLeagueDbConfigured || !mappings.length) return new Map<string, StoredSleeperPlayerPhotoMapping>()
  const existing = await loadSleeperPlayerPhotoMappings(mappings.map(({ sportsDataPlayerId }) => sportsDataPlayerId))
  const changed = mappings.filter((mapping) => {
    const current = existing.get(mapping.sportsDataPlayerId)
    return !current
      || current.sleeperPlayerId !== mapping.sleeperPlayerId
      || current.matchMethod !== mapping.matchMethod
      || current.playerName !== mapping.playerName
      || current.team !== mapping.team
      || current.positionGroup !== mapping.positionGroup
  })

  if (changed.length) {
    await db.insert(sleeperPlayerPhotoMappings).values(changed.map((mapping) => {
      const current = existing.get(mapping.sportsDataPlayerId)
      const sameSleeperPlayer = current?.sleeperPlayerId === mapping.sleeperPlayerId
      return {
        ...mapping,
        imageAvailable: sameSleeperPlayer ? current.imageAvailable : null,
        imageCheckedAt: sameSleeperPlayer ? current.imageCheckedAt : null,
        updatedAt: new Date(),
      }
    })).onConflictDoUpdate({
      target: sleeperPlayerPhotoMappings.sportsDataPlayerId,
      set: {
        sleeperPlayerId: sql`excluded.sleeper_player_id`,
        matchMethod: sql`excluded.match_method`,
        playerName: sql`excluded.player_name`,
        team: sql`excluded.team`,
        positionGroup: sql`excluded.position_group`,
        imageAvailable: sql`excluded.image_available`,
        imageCheckedAt: sql`excluded.image_checked_at`,
        updatedAt: sql`excluded.updated_at`,
      },
    })
  }

  const result = new Map<string, StoredSleeperPlayerPhotoMapping>(existing)
  for (const mapping of changed) {
    const current = existing.get(mapping.sportsDataPlayerId)
    const sameSleeperPlayer = current?.sleeperPlayerId === mapping.sleeperPlayerId
    result.set(mapping.sportsDataPlayerId, {
      ...mapping,
      imageAvailable: sameSleeperPlayer ? current.imageAvailable : null,
      imageCheckedAt: sameSleeperPlayer ? current.imageCheckedAt : null,
      updatedAt: new Date(),
    })
  }
  return result
}

export async function recordSleeperPlayerImageAvailability(sleeperPlayerId: string, available: boolean) {
  if (!isLeagueDbConfigured) return
  const recheckBefore = new Date(Date.now() - 24 * 60 * 60 * 1000)
  await db.update(sleeperPlayerPhotoMappings)
    .set({ imageAvailable: available, imageCheckedAt: new Date() })
    .where(and(
      eq(sleeperPlayerPhotoMappings.sleeperPlayerId, sleeperPlayerId),
      sql`(${sleeperPlayerPhotoMappings.imageAvailable} is distinct from ${available}
        or ${sleeperPlayerPhotoMappings.imageCheckedAt} is null
        or ${sleeperPlayerPhotoMappings.imageCheckedAt} < ${recheckBefore})`,
    ))
}
