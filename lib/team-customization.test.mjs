import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { areFeaturedPlayersAvailable, isTeamImageLibraryPath, isValidFeaturedPlayerSelection, TEAM_IMAGE_LIBRARY } from './team-customization.ts'

test('stock helmet library contains all 35 individual assets and rejects arbitrary paths', () => {
  assert.equal(TEAM_IMAGE_LIBRARY.length, 35)
  for (const image of TEAM_IMAGE_LIBRARY) {
    assert.equal(existsSync(new URL(`../public${image.path}`, import.meta.url)), true, `${image.path} must exist`)
    assert.equal(isTeamImageLibraryPath(image.path), true)
  }
  assert.equal(isTeamImageLibraryPath('/team-image-library/not-a-helmet.png'), false)
  assert.equal(isTeamImageLibraryPath('https://example.com/image.png'), false)
})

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
