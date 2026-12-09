import assert from 'node:assert/strict'
import test from 'node:test'
import { getCurrentMemberStreak } from './team-record.ts'

const matchup = (week, homePoints, awayPoints, overrides = {}) => ({
  week,
  homeMemberId: 'team-a',
  awayMemberId: 'team-b',
  homePoints,
  awayPoints,
  isFinal: true,
  ...overrides,
})

test('derives the current win or loss streak from finalized matchups, newest first', () => {
  assert.equal(getCurrentMemberStreak([
    matchup(1, 10, 4),
    matchup(3, 5, 9),
    matchup(2, 8, 3),
  ], 'team-a'), 'L1')
  assert.equal(getCurrentMemberStreak([
    matchup(1, 10, 4),
    matchup(3, 5, 9),
    matchup(2, 8, 3),
  ], 'team-b'), 'W1')
  assert.equal(getCurrentMemberStreak([
    matchup(2, 8, 3),
    matchup(1, 10, 4),
  ], 'team-a'), 'W2')
})

test('ignores unfinished results and stops a streak at a tie', () => {
  assert.equal(getCurrentMemberStreak([
    matchup(1, 10, 4),
    matchup(2, 5, 5),
    matchup(3, 8, 2, { isFinal: false }),
  ], 'team-a'), null)
  assert.equal(getCurrentMemberStreak([
    matchup(1, 10, 4),
    matchup(2, 8, 3),
  ], 'team-a'), 'W2')
  assert.equal(getCurrentMemberStreak([
    matchup(1, 5, 5),
    matchup(2, 8, 3),
  ], 'team-a'), 'W1')
})

test('returns no streak when the member has no finalized matchup', () => {
  assert.equal(getCurrentMemberStreak([matchup(1, 10, 4)], 'missing-team'), null)
  assert.equal(getCurrentMemberStreak([
    matchup(1, 10, 4, { isFinal: false }),
  ], 'team-a'), null)
})
