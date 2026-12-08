import assert from 'node:assert/strict'
import test from 'node:test'
import { getPlayerHeadshotUrl } from './player-headshots.ts'

const player = {
  headshot: 'https://example.test/preferred.jpg',
  headshotWithBackground: 'https://example.test/background.jpg',
  headshotNoBackground: 'https://example.test/transparent.png',
}

test('uses the preferred hosted image by default', () => {
  assert.equal(getPlayerHeadshotUrl(player), player.headshot)
})

test('selects background and transparent variants where requested', () => {
  assert.equal(getPlayerHeadshotUrl(player, 'with-background'), player.headshotWithBackground)
  assert.equal(getPlayerHeadshotUrl(player, 'no-background'), player.headshotNoBackground)
})

test('falls back to available variants and returns null when no image exists', () => {
  assert.equal(getPlayerHeadshotUrl({ headshot: null, headshotWithBackground: null, headshotNoBackground: player.headshotNoBackground }, 'preferred'), player.headshotNoBackground)
  assert.equal(getPlayerHeadshotUrl({ headshot: null, headshotWithBackground: null, headshotNoBackground: null }), null)
})
