import { sql } from 'drizzle-orm'
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import type { DefensiveStats, LeagueState, NflPlayer } from '@/lib/league/types'

export const mockLeagueState = pgTable('famous_mock_league_state', {
  id: text('id').primaryKey(),
  payload: jsonb('payload').$type<LeagueState>().notNull(),
  revision: integer('revision').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const sleeperPlayerPhotoMappings = pgTable('sleeper_player_photo_mappings', {
  sportsDataPlayerId: text('sportsdata_player_id').primaryKey(),
  sleeperPlayerId: text('sleeper_player_id').notNull(),
  matchMethod: text('match_method').notNull(),
  playerName: text('player_name').notNull(),
  team: text('team').notNull(),
  positionGroup: text('position_group').notNull(),
  imageAvailable: boolean('image_available'),
  imageCheckedAt: timestamp('image_checked_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const playerGameStats = pgTable('player_game_stats', {
  sportsDataPlayerId: text('sportsdata_player_id').notNull(),
  season: integer('season').notNull(),
  seasonType: text('season_type').notNull().default('REG'),
  gameId: text('game_id').notNull(),
  week: integer('week').notNull(),
  gameDate: date('game_date', { mode: 'string' }),
  opponent: text('opponent'),
  played: boolean('played').notNull().default(true),
  providerUpdatedAt: text('provider_updated_at'),
  stats: jsonb('stats').$type<DefensiveStats>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('player_game_stats_identity_uidx').on(table.sportsDataPlayerId, table.season, table.seasonType, table.gameId),
  index('player_game_stats_player_season_week_idx').on(table.sportsDataPlayerId, table.season, table.week),
])

export const playerStatsWeekSyncs = pgTable('player_stats_week_syncs', {
  season: integer('season').notNull(),
  seasonType: text('season_type').notNull().default('REG'),
  week: integer('week').notNull(),
  recordCount: integer('record_count').notNull().default(0),
  lineCount: integer('line_count').notNull().default(0),
  syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('player_stats_week_sync_identity_uidx').on(table.season, table.seasonType, table.week),
])

export const leagues = pgTable('leagues', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  commissionerId: text('commissioner_id').notNull(),
  season: integer('season').notNull(),
  currentWeek: integer('current_week').notNull().default(1),
  teamLimit: integer('team_limit').notNull().default(10),
  rosterLimit: integer('roster_limit').notNull().default(17),
  formation: text('formation').notNull().default('4-3'),
  draftStatus: text('draft_status').notNull().default('scheduled'),
  nextDraftAt: timestamp('next_draft_at', { withTimezone: true }).notNull(),
  scoring: jsonb('scoring').$type<Record<string, number>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const leagueMembers = pgTable('league_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  leagueId: uuid('league_id').notNull().references(() => leagues.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull(),
  displayName: text('display_name').notNull(),
  teamName: text('team_name').notNull(),
  primaryColor: text('primary_color').notNull().default('#041e42'),
  secondaryColor: text('secondary_color').notNull().default('#b7cbdc'),
  role: text('role').notNull().default('manager'),
  formation: text('formation').notNull().default('4-3'),
  wins: integer('wins').notNull().default(0),
  losses: integer('losses').notNull().default(0),
  ties: integer('ties').notNull().default(0),
  pointsFor: doublePrecision('points_for').notNull().default(0),
  pointsAgainst: doublePrecision('points_against').notNull().default(0),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('league_members_league_user_uidx').on(table.leagueId, table.userId),
  uniqueIndex('league_members_league_team_uidx').on(table.leagueId, table.teamName),
])

export const leagueMemberCustomizations = pgTable('league_member_customizations', {
  memberId: uuid('member_id').primaryKey().references(() => leagueMembers.id, { onDelete: 'cascade' }),
  primaryColor: text('primary_color').notNull().default('#041e42'),
  secondaryColor: text('secondary_color').notNull().default('#b7cbdc'),
  accentColor: text('accent_color').notNull().default('#0a2a53'),
  tagline: text('tagline'),
  teamImagePath: text('team_image_path'),
  featuredPlayerIds: text('featured_player_ids').array().$type<(string | null)[]>().notNull().default(sql`'{}'::text[]`),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const leagueInvites = pgTable('league_invites', {
  tokenHash: text('token_hash').primaryKey(),
  leagueId: uuid('league_id').notNull().references(() => leagues.id, { onDelete: 'cascade' }),
  createdBy: text('created_by').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  uses: integer('uses').notNull().default(0),
  maxUses: integer('max_uses').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const leagueDraftPicks = pgTable('league_draft_picks', {
  id: uuid('id').defaultRandom().primaryKey(),
  leagueId: uuid('league_id').notNull().references(() => leagues.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull().references(() => leagueMembers.id, { onDelete: 'cascade' }),
  week: integer('week').notNull(),
  pickNumber: integer('pick_number').notNull(),
  round: integer('round').notNull(),
  playerId: text('player_id').notNull(),
  player: jsonb('player').$type<NflPlayer>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('league_draft_picks_order_uidx').on(table.leagueId, table.week, table.pickNumber),
  uniqueIndex('league_draft_picks_player_uidx').on(table.leagueId, table.week, table.playerId),
])

export const leagueRosterEntries = pgTable('league_roster_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  leagueId: uuid('league_id').notNull().references(() => leagues.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull().references(() => leagueMembers.id, { onDelete: 'cascade' }),
  week: integer('week').notNull(),
  playerId: text('player_id').notNull(),
  slot: text('slot'),
  player: jsonb('player').$type<NflPlayer>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('league_roster_player_uidx').on(table.leagueId, table.week, table.playerId),
  uniqueIndex('league_roster_starter_slot_uidx').on(table.leagueId, table.week, table.memberId, table.slot).where(sql`${table.slot} is not null`),
])

export const leagueMatchups = pgTable('league_matchups', {
  id: uuid('id').defaultRandom().primaryKey(),
  leagueId: uuid('league_id').notNull().references(() => leagues.id, { onDelete: 'cascade' }),
  week: integer('week').notNull(),
  homeMemberId: uuid('home_member_id').notNull().references(() => leagueMembers.id, { onDelete: 'cascade' }),
  awayMemberId: uuid('away_member_id').notNull().references(() => leagueMembers.id, { onDelete: 'cascade' }),
  homePoints: doublePrecision('home_points').notNull().default(0),
  awayPoints: doublePrecision('away_points').notNull().default(0),
  isFinal: boolean('is_final').notNull().default(false),
}, (table) => [
  uniqueIndex('league_matchups_week_pairing_uidx').on(table.leagueId, table.week, table.homeMemberId, table.awayMemberId),
])

export const leagueChatMessages = pgTable('league_chat_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  leagueId: uuid('league_id').notNull().references(() => leagues.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull().references(() => leagueMembers.id, { onDelete: 'cascade' }),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
