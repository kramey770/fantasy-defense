import assert from 'node:assert/strict'
import test from 'node:test'
import { hasPostgresError } from './errors.ts'

test('matches PostgreSQL errors wrapped by Drizzle through cause', () => {
  const postgresError = Object.assign(new Error('relation "league_member_customizations" does not exist'), { code: '42P01' })
  const drizzleError = new Error('Failed query: select ...', { cause: postgresError })

  assert.equal(hasPostgresError(drizzleError, '42P01', 'league_member_customizations'), true)
})

test('matches direct PostgreSQL errors without swallowing unrelated failures', () => {
  const missingRelation = Object.assign(new Error('relation "league_member_customizations" does not exist'), { code: '42P01' })
  const connectionError = Object.assign(new Error('database connection refused'), { code: 'ECONNREFUSED' })

  assert.equal(hasPostgresError(missingRelation, '42P01', 'league_member_customizations'), true)
  assert.equal(hasPostgresError(connectionError, '42P01', 'league_member_customizations'), false)
  assert.equal(hasPostgresError(missingRelation, '42P01', 'league_roster_entries'), false)
})

test('does not loop on a cyclic error cause chain', () => {
  const error = new Error('cyclic')
  Object.defineProperty(error, 'cause', { value: error })

  assert.equal(hasPostgresError(error, '42P01'), false)
})
