import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { areFeaturedPlayersAvailable, getDefaultLeagueTeamAppearance, getDefaultTeamImagePath, isTeamImageLibraryPath, isValidFeaturedPlayerSelection, TEAM_IMAGE_LIBRARY, TEAM_IMAGE_PICKER_LIBRARY } from './team-customization.ts'

test('stock helmet library contains all 35 individual assets and rejects arbitrary paths', () => {
  assert.equal(TEAM_IMAGE_LIBRARY.length, 35)
  for (const image of TEAM_IMAGE_LIBRARY) {
    assert.equal(existsSync(new URL(`../public${image.path}`, import.meta.url)), true, `${image.path} must exist`)
    assert.equal(isTeamImageLibraryPath(image.path), true)
  }
  assert.equal(isTeamImageLibraryPath('/team-image-library/not-a-helmet.png'), false)
  assert.equal(isTeamImageLibraryPath('https://example.com/image.png'), false)
})

test('team image picker does not offer yellow or gold helmets', () => {
  assert.equal(TEAM_IMAGE_PICKER_LIBRARY.some(({ name }) => /amber|gold|lemon|chartreuse|yellow|lime/i.test(name)), false)
})

test('default stock helmet assignment is stable and uses a library image', () => {
  const firstAssignment = getDefaultTeamImagePath('team-identifier')
  assert.equal(getDefaultTeamImagePath('team-identifier'), firstAssignment)
  assert.equal(TEAM_IMAGE_PICKER_LIBRARY.some(({ path }) => path === firstAssignment), true)
})

test('default league slots use distinct stock helmets and colors with stable rollover', () => {
  const appearances = Array.from({ length: 16 }, (_, index) => getDefaultLeagueTeamAppearance(index + 1))
  assert.equal(new Set(appearances.map(({ primaryColor }) => primaryColor)).size, 16)
  assert.equal(new Set(appearances.map(({ teamImagePath }) => teamImagePath)).size, 16)
  assert.equal(appearances.every(({ teamImagePath }) => TEAM_IMAGE_PICKER_LIBRARY.some((image) => image.path === teamImagePath)), true)
  assert.deepEqual(appearances.slice(0, 3).map(({ teamImagePath }) => teamImagePath), [
    '/team-image-library/green-helmet.png',
    '/team-image-library/red-helmet.png',
    '/team-image-library/helmet-29-hot-pink.png',
  ])
  assert.deepEqual(getDefaultLeagueTeamAppearance(1), getDefaultLeagueTeamAppearance(17))
  assert.deepEqual(getDefaultLeagueTeamAppearance(0), getDefaultLeagueTeamAppearance(1))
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
