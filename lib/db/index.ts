import 'server-only'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from './schema'

const globalForDb = globalThis as typeof globalThis & { famousPool?: Pool }

export const isLeagueDbConfigured = Boolean(process.env.DATABASE_URL)
export const pool = globalForDb.famousPool ?? new Pool({ connectionString: process.env.DATABASE_URL })

if (process.env.NODE_ENV !== 'production') globalForDb.famousPool = pool

export const db = drizzle(pool, { schema })
