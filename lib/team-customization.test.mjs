import assert from 'node:assert/strict'
import test from 'node:test'
import { areFeaturedPlayersAvailable, isValidFeaturedPlayerSelection } from './team-customization.ts'

test('featured player positions may be left empty but cannot repeat a player', () => {
  assert.equal(isValidFeaturedPlayerSelection(['player-1', null, 'player-2']), true)
  assert.equal(isValidFeaturedPlayerSelection([null, null, null]), true)
  assert.equal(isValidFeaturedPlayerSelection(['player-1', 'player-1', null]), false)
})

test('featured player selection is limited to three non-empty roster IDs', () => {
  assert.equal(isValidFeaturedPlayerSelection(['one', 'two', 'three', 'four']), false)
  assert.equal(isValidFeaturedPlayerSelection(['', null]), false)
  assert.equal(isValidFeaturedPlayerSelection(['one', 42, null]), false)
})

test('only current roster players or previously saved stale selections can be retained', () => {
  assert.equal(areFeaturedPlayersAvailable(['owned', null], new Set(['owned']), new Set()), true)
  assert.equal(areFeaturedPlayersAvailable(['stale', null], new Set(), new Set(['stale'])), true)
  assert.equal(areFeaturedPlayersAvailable(['not-owned', null], new Set(), new Set()), false)
})
