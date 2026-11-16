import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import type { LeagueState } from '@/lib/league/types'

export const mockLeagueState = pgTable('famous_mock_league_state', {
  id: text('id').primaryKey(),
  payload: jsonb('payload').$type<LeagueState>().notNull(),
  revision: integer('revision').notNull().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
