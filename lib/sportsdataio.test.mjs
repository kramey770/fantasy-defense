import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyDefensiveStats,
  fetchSportsDataIO,
  mapSportsDataIODefensiveStats,
  mapSportsDataIOPlayer,
} from './sportsdataio.ts'

test('maps SportsDataIO defensive statistics into the league stat line', () => {
  const stats = mapSportsDataIODefensiveStats({
    Played: true,
    SoloTackles: '5',
    AssistedTackles: 2,
    Sacks: 1.5,
    Interceptions: 1,
    InterceptionReturnYards: 18,
    FumblesForced: 1,
    BlockedKicks: 1,
    BlockedPunts: 2,
  })

  assert.equal(stats.games, 1)
  assert.equal(stats.tackles, 7)
  assert.equal(stats.sacks, 1.5)
  assert.equal(stats.interceptionYards, 18)
  assert.equal(stats.forcedFumbles, 1)
  assert.equal(stats.blockedKicksPunts, 3)
})

test('maps SportsDataIO bio fields without substituting another player feed', () => {
  const player = mapSportsDataIOPlayer({
    PlayerID: 123,
    Name: 'Test Defender',
    Team: 'BUF',
    Position: 'LB',
    Number: 54,
    Height: 74,
    Weight: 235,
    InjuryStatus: 'Questionable',
    College: 'Test University',
    PhotoUrl: 'https://example.test/player.jpg',
  }, emptyDefensiveStats())

  assert.equal(player?.id, '123')
  assert.equal(player?.name, 'Test Defender')
  assert.equal(player?.group, 'LB')
  assert.equal(player?.height, '74')
  assert.equal(player?.weight, 235)
  assert.equal(player?.injuryStatus, 'Questionable')
  assert.equal(player?.headshot, 'https://example.test/player.jpg')
})

test('sends the API key in the subscription header, not the request URL', async () => {
  const originalFetch = globalThis.fetch
  let requestUrl = ''
  let requestHeaders
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input)
    requestHeaders = new Headers(init?.headers)
    return new Response('[]', { status: 200 })
  }

  try {
    assert.deepEqual(await fetchSportsDataIO('scores/json/PlayersByAvailable', 'secret-test-key', 60), [])
    assert.equal(requestUrl, 'https://api.sportsdata.io/v3/nfl/scores/json/PlayersByAvailable')
    assert.equal(requestHeaders?.get('Ocp-Apim-Subscription-Key'), 'secret-test-key')
    assert.equal(requestUrl.includes('secret-test-key'), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})
