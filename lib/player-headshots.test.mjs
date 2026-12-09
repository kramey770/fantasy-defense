import assert from 'node:assert/strict'
import test from 'node:test'
import { getPlayerHeadshotCandidates, getPlayerHeadshotUrl } from './player-headshots.ts'

const player = {
  id: '26176',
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

test('tries a mapped Sleeper image before SportsDataIO photo candidates', () => {
  assert.deepEqual(getPlayerHeadshotCandidates({ ...player, sleeperPlayerId: '13094' }), [
    '/api/player-images/sleeper/13094',
    player.headshot,
    player.headshotWithBackground,
    player.headshotNoBackground,
  ])
})

test('uses the persistent ID lookup for older saved player snapshots', () => {
  assert.deepEqual(getPlayerHeadshotCandidates(player), [
    '/api/player-images/player/26176',
    player.headshot,
    player.headshotWithBackground,
    player.headshotNoBackground,
  ])
})

test('does not query the mapping endpoint for current players known to be unmatched', () => {
  assert.deepEqual(getPlayerHeadshotCandidates({ ...player, sleeperPlayerId: null }), [
    player.headshot,
    player.headshotWithBackground,
    player.headshotNoBackground,
  ])
})
