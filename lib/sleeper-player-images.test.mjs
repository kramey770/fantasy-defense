import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildSleeperPlayerImageIndex,
  getSleeperPlayerPhotoMapping,
  getSleeperImageContentType,
  parseSleeperPlayerDirectory,
  withSleeperPlayerMapping,
} from './sleeper-player-images.ts'

function famousPlayer(overrides = {}) {
  return {
    id: '26176',
    name: 'Jared Harrison-Hunte',
    team: 'ARI',
    position: 'DE',
    group: 'DL',
    headshot: null,
    headshotWithBackground: null,
    headshotNoBackground: null,
    ...overrides,
  }
}

function sleeperRecord(overrides = {}) {
  return {
    player_id: '13094',
    fantasy_data_id: 26176,
    full_name: 'Jared Harrison-Hunte',
    team: 'ARI',
    position: 'DT',
    fantasy_positions: ['DL'],
    ...overrides,
  }
}

function imageIndex(records) {
  return buildSleeperPlayerImageIndex(parseSleeperPlayerDirectory(Object.fromEntries(
    records.map((record, index) => [`record-${index}`, record]),
  )))
}

test('matches the verified FantasyData ID and maps the canonical ID to Sleeper player_id', () => {
  const player = withSleeperPlayerMapping(famousPlayer(), imageIndex([sleeperRecord()]))

  assert.equal(player.id, '26176')
  assert.equal(player.sleeperPlayerId, '13094')
  assert.deepEqual(getSleeperPlayerPhotoMapping(famousPlayer(), imageIndex([sleeperRecord()])), {
    sportsDataPlayerId: '26176',
    sleeperPlayerId: '13094',
    matchMethod: 'fantasy_data_id',
    playerName: 'Jared Harrison-Hunte',
    team: 'ARI',
    positionGroup: 'DL',
  })
})

test('falls back to a unique exact name, team, and compatible position when provider IDs differ', () => {
  const player = withSleeperPlayerMapping(famousPlayer({
    id: '25526',
    name: 'Andre Carter II',
    team: 'LAC',
    position: 'OLB',
    group: 'LB',
  }), imageIndex([sleeperRecord({
    player_id: '11084',
    fantasy_data_id: 24090,
    full_name: 'Andre Carter II',
    team: 'LAC',
    position: 'LB',
    fantasy_positions: ['LB'],
  })]))

  assert.equal(player.id, '25526')
  assert.equal(player.sleeperPlayerId, '11084')
})

test('does not trust a matching FantasyData ID when the player details conflict', () => {
  const player = withSleeperPlayerMapping(famousPlayer({
    id: '12345',
    name: 'Target Defender',
    team: 'BUF',
  }), imageIndex([
    sleeperRecord({
      player_id: 'wrong-player',
      fantasy_data_id: 12345,
      full_name: 'Different Defender',
      team: 'NYJ',
    }),
    sleeperRecord({
      player_id: 'target-player',
      fantasy_data_id: 67890,
      full_name: 'Target Defender',
      team: 'BUF',
    }),
  ]))

  assert.equal(player.sleeperPlayerId, 'target-player')
})

test('rejects a name-only candidate when its team is missing', () => {
  const player = withSleeperPlayerMapping(famousPlayer(), imageIndex([sleeperRecord({ team: null })]))

  assert.equal(player.sleeperPlayerId, null)
})

test('does not accept an ambiguous name, team, and position match', () => {
  const player = withSleeperPlayerMapping(famousPlayer({ id: 'missing-id' }), imageIndex([
    sleeperRecord({ player_id: '13094', fantasy_data_id: null }),
    sleeperRecord({ player_id: '13095', fantasy_data_id: null }),
  ]))

  assert.equal(player.sleeperPlayerId, null)
})

test('keeps existing SportsDataIO photo data and player ID while recording the Sleeper mapping', () => {
  const existing = 'https://sportsdata.example/player.jpg'
  const player = withSleeperPlayerMapping(famousPlayer({ headshot: existing }), imageIndex([sleeperRecord()]))

  assert.equal(player.id, '26176')
  assert.equal(player.headshot, existing)
  assert.equal(player.sleeperPlayerId, '13094')
})

test('rejects an invalid top-level Sleeper payload', () => {
  assert.throws(() => parseSleeperPlayerDirectory([]), /not a player map/)
})

test('identifies image content from bytes rather than the CDN MIME header', () => {
  assert.equal(getSleeperImageContentType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png')
  assert.equal(getSleeperImageContentType(Uint8Array.from([0xff, 0xd8, 0xff])), 'image/jpeg')
  assert.equal(getSleeperImageContentType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), 'image/webp')
  assert.equal(getSleeperImageContentType(Uint8Array.from([0x3c, 0x68, 0x74, 0x6d, 0x6c])), null)
})
