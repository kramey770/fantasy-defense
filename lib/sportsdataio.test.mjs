import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyDefensiveStats,
  fetchSportsDataIO,
  mapSportsDataIOHeadshots,
  mapSportsDataIODefensiveStats,
  mapSportsDataIOPlayer,
  sportsDataImageUrl,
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

test('preserves supplied zero-valued defensive stats as zero', () => {
  const stats = mapSportsDataIODefensiveStats({
    Played: true,
    SoloTackles: 0,
    AssistedTackles: 0,
    Sacks: 0,
  })

  assert.equal(stats.games, 1)
  assert.equal(stats.soloTackles, 0)
  assert.equal(stats.assistedTackles, 0)
  assert.equal(stats.sacks, 0)
})

test('maps SportsDataIO bio and headshot fields without substituting another player feed', () => {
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
    UsaTodayHeadshotUrl: 'https://example.test/player.jpg',
    UsaTodayHeadshotNoBackgroundUrl: 'https://example.test/player-no-background.jpg',
  }, emptyDefensiveStats())

  assert.equal(player?.id, '123')
  assert.equal(player?.name, 'Test Defender')
  assert.equal(player?.group, 'LB')
  assert.equal(player?.height, '74')
  assert.equal(player?.weight, 235)
  assert.equal(player?.injuryStatus, 'Questionable')
  assert.equal(player?.headshot, 'https://example.test/player.jpg')
})

test('uses the no-background headshot when the primary SportsDataIO URL is missing', () => {
  const player = mapSportsDataIOPlayer({
    PlayerID: 123,
    Name: 'Test Defender',
    Team: 'BUF',
    Position: 'LB',
    UsaTodayHeadshotNoBackgroundUrl: 'https://example.test/player-no-background.jpg',
  }, emptyDefensiveStats())

  assert.equal(player?.headshot, 'https://example.test/player-no-background.jpg')
})

test('preserves the legacy PhotoUrl field as a final fallback', () => {
  const player = mapSportsDataIOPlayer({
    PlayerID: 123,
    Name: 'Test Defender',
    Team: 'BUF',
    Position: 'LB',
    PhotoUrl: 'https://example.test/player.jpg',
  }, emptyDefensiveStats())

  assert.equal(player?.headshot, 'https://example.test/player.jpg')
})

test('maps hosted headshots by SportsDataIO PlayerID and prefers the configured URL', () => {
  const headshots = mapSportsDataIOHeadshots([
    {
      PlayerID: 123,
      Name: 'Different display name',
      PreferredHostedHeadshotUrl: 'https://example.test/preferred.jpg',
      HostedHeadshotWithBackgroundUrl: 'https://example.test/background.jpg',
      HostedHeadshotNoBackgroundUrl: 'https://example.test/transparent.png',
    },
  ])
  const player = mapSportsDataIOPlayer({
    PlayerID: 123,
    Name: 'Test Defender',
    Team: 'BUF',
    Position: 'LB',
    UsaTodayHeadshotUrl: 'https://example.test/legacy.jpg',
  }, emptyDefensiveStats(), [], headshots.get('123'))

  assert.equal(headshots.size, 1)
  assert.equal(headshots.has('Different display name'), false)
  assert.equal(player?.headshot, 'https://example.test/preferred.jpg')
  assert.equal(player?.headshotWithBackground, 'https://example.test/background.jpg')
  assert.equal(player?.headshotNoBackground, 'https://example.test/transparent.png')
})

test('rejects scrambled and non-HTTP image values while accepting protocol-relative URLs', () => {
  assert.equal(sportsDataImageUrl({ PreferredHostedHeadshotUrl: 'Scrambled' }, 'PreferredHostedHeadshotUrl'), null)
  assert.equal(sportsDataImageUrl({ PreferredHostedHeadshotUrl: 'javascript:alert(1)' }, 'PreferredHostedHeadshotUrl'), null)
  assert.equal(sportsDataImageUrl({ PreferredHostedHeadshotUrl: '//images.example.test/player.jpg' }, 'PreferredHostedHeadshotUrl'), 'https://images.example.test/player.jpg')
})

test('omits scrambled hosted headshots so player-feed URLs and the UI fallback can be used', () => {
  const headshots = mapSportsDataIOHeadshots([{
    PlayerID: 123,
    PreferredHostedHeadshotUrl: 'Scrambled',
    HostedHeadshotWithBackgroundUrl: 'Scrambled',
    HostedHeadshotNoBackgroundUrl: 'Scrambled',
  }])
  const player = mapSportsDataIOPlayer({
    PlayerID: 123,
    Name: 'Test Defender',
    Team: 'BUF',
    Position: 'LB',
    UsaTodayHeadshotUrl: 'https://example.test/legacy.jpg',
  }, emptyDefensiveStats(), [], headshots.get('123'))

  assert.equal(headshots.size, 1)
  assert.deepEqual(headshots.get('123'), { preferred: null, withBackground: null, noBackground: null })
  assert.equal(player?.headshot, 'https://example.test/legacy.jpg')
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
