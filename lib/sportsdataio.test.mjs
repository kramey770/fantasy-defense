import assert from 'node:assert/strict'
import test from 'node:test'
import {
  emptyDefensiveStats,
  fetchSportsDataIO,
  getStatsWeekLimit,
  mapSportsDataIOHeadshots,
  mapSportsDataIODefensiveStats,
  mapSportsDataIOPlayer,
  mapSportsDataIOPlayerGameStatLine,
  sportsDataImageUrl,
} from './sportsdataio.ts'

test('uses completed game status when schedule scores are absent', () => {
  assert.equal(getStatsWeekLimit([
    { Week: 13, Status: 'Final', HomeScore: null, AwayScore: null },
    { Week: 14, Status: 'F/OT', HomeScore: null, AwayScore: null },
    { Week: 15, Status: 'Scheduled', HomeScore: null, AwayScore: null },
  ], 18), 14)
})

test('uses completed scores and limits empty schedules to week one', () => {
  assert.equal(getStatsWeekLimit([{ Week: 7, Status: 'InProgress', HomeScore: 14, AwayScore: 7 }], 18), 7)
  assert.equal(getStatsWeekLimit([{ Week: 8, Status: 'Scheduled', HomeScore: null, AwayScore: null }], 18), 1)
})

test('maps SportsDataIO defensive statistics into the league stat line', () => {
  const stats = mapSportsDataIODefensiveStats({
    Played: true,
    SoloTackles: '5',
    AssistedTackles: 2,
    Sacks: 1.5,
    DefensiveSnapsPlayed: 56,
    Interceptions: 1,
    InterceptionReturnYards: 18,
    FumblesForced: 1,
    BlockedKicks: 1,
    BlockedPunts: 2,
  })

  assert.equal(stats.games, 1)
  assert.equal(stats.tackles, 7)
  assert.equal(stats.sacks, 1.5)
  assert.equal(stats.defensiveSnaps, 56)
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

test('maps regular-season game identity and metadata without rounding provider stats', () => {
  const line = mapSportsDataIOPlayerGameStatLine({
    PlayerID: 123,
    GameKey: '2026-REG-1-BUF-BAL',
    GameDate: '2026-09-13T13:00:00',
    Week: 1,
    Opponent: 'BAL',
    Played: 1,
    SoloTackles: 1.4,
    Interceptions: 0.2,
  }, 2026)

  assert.equal(line?.playerId, '123')
  assert.equal(line?.season, 2026)
  assert.equal(line?.week, 1)
  assert.equal(line?.gameId, '2026-REG-1-BUF-BAL')
  assert.equal(line?.gameDate, '2026-09-13T13:00:00')
  assert.equal(line?.opponent, 'BAL')
  assert.equal(line?.played, true)
  assert.equal(line?.stats.soloTackles, 1.4)
  assert.equal(line?.stats.interceptions, 0.2)
})

test('rejects provider records without a player, game, or valid week', () => {
  assert.equal(mapSportsDataIOPlayerGameStatLine({ PlayerID: 123, GameKey: 'g', Week: 1 }, 2026)?.played, true)
  assert.equal(mapSportsDataIOPlayerGameStatLine({ PlayerID: 123, Week: 1 }, 2026), null)
  assert.equal(mapSportsDataIOPlayerGameStatLine({ GameKey: 'g', Week: 1 }, 2026), null)
  assert.equal(mapSportsDataIOPlayerGameStatLine({ PlayerID: 123, GameKey: 'g', Week: 1.5 }, 2026), null)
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
