import assert from 'node:assert/strict'
import test from 'node:test'
import { buildRoundRobinPairings, snakeDraftMemberIndex } from './scheduling.ts'

test('snake draft reverses manager order on every other round', () => {
  const indexes = Array.from({ length: 12 }, (_, pick) => snakeDraftMemberIndex(pick, 3))
  assert.deepEqual(indexes, [0, 1, 2, 2, 1, 0, 0, 1, 2, 2, 1, 0])
})

test('round robin schedule covers every pair once and reverses the return fixture', () => {
  const members = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const firstLeg = [1, 2, 3].flatMap((week) => buildRoundRobinPairings(members, week))
  const pairKeys = firstLeg.map((pairing) => [pairing.homeMemberId, pairing.awayMemberId].sort().join(':'))
  assert.equal(new Set(pairKeys).size, 6)
  assert.equal(buildRoundRobinPairings(members, 4).length, 2)
  assert.deepEqual(buildRoundRobinPairings(members, 1).map(({ homeMemberId, awayMemberId }) => `${awayMemberId}:${homeMemberId}`), buildRoundRobinPairings(members, 4).map(({ homeMemberId, awayMemberId }) => `${homeMemberId}:${awayMemberId}`))
})

test('odd leagues schedule one bye each week', () => {
  const pairings = buildRoundRobinPairings(['a', 'b', 'c'].map((id) => ({ id })), 1)
  assert.equal(pairings.length, 1)
  assert.notEqual(pairings[0].homeMemberId, pairings[0].awayMemberId)
})
