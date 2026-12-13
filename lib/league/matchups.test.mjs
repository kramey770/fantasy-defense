import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildNflMatchups,
  calculateIdpPoints,
  findNextNflWeek,
  getDefensivePositionGroup,
  sumDefensiveStats,
} from './matchups.ts'
import { buildUniquePlayerNameIndex, normalizePlayerName } from './player-identifiers.ts'

const noStats = () => ({
  games: 1,
  soloTackles: 0,
  assistedTackles: 0,
  tackles: 0,
  sacks: 0,
  sackYards: 0,
  tacklesForLoss: 0,
  tacklesForLossYards: 0,
  defensiveSnaps: 0,
  quarterbackHits: 0,
  quarterbackHurries: 0,
  quarterbackKnockdowns: 0,
  battedPasses: 0,
  interceptions: 0,
  interceptionYards: 0,
  interceptionReturnTouchdowns: 0,
  interceptionReturns: 0,
  passesDefended: 0,
  defensiveTargets: 0,
  defensiveCompletionsAllowed: 0,
  forcedFumbles: 0,
  fumblesRecovered: 0,
  fumbleRecoveryYards: 0,
  safeties: 0,
  defensiveTouchdowns: 0,
  missedTackles: 0,
  specialTeamsTackles: 0,
  specialTeamsAssistedTackles: 0,
  blockedKicksPunts: 0,
  specialTeamsForcedFumbles: 0,
  specialTeamsFumbleRecoveries: 0,
  blitzes: 0,
})

test('sums defensive snaps and defaults missing stats from legacy snapshots to zero', () => {
  const legacy = noStats()
  delete legacy.defensiveSnaps
  const current = noStats()
  current.defensiveSnaps = 54

  const total = sumDefensiveStats(legacy, current)

  assert.equal(total.defensiveSnaps, 54)
  assert.equal(Number.isNaN(total.sacks), false)
})

const game = (gameId, week, homeTeam, awayTeam, homeScore, awayScore) => ({
  gameId,
  season: 2026,
  seasonType: 'REG',
  week,
  homeTeam,
  awayTeam,
  homeScore,
  awayScore,
})

test('IDP scoring matches the league defensive scoring rules', () => {
  const stats = { ...noStats(), soloTackles: 4, assistedTackles: 2, sacks: 1, interceptions: 1 }
  assert.equal(calculateIdpPoints(stats), 15.5)
})

test('groups safety position codes with defensive backs', () => {
  assert.equal(getDefensivePositionGroup('SAF'), 'DB')
  assert.equal(getDefensivePositionGroup('FS'), 'DB')
  assert.equal(getDefensivePositionGroup('QB'), null)
})

test('normalizes player names and excludes ambiguous name joins', () => {
  const index = buildUniquePlayerNameIndex([
    { id: '1', name: 'A.J. Brown' },
    { id: '2', name: 'Jose Garcia' },
    { id: '3', name: 'Jordan Smith' },
    { id: '4', name: 'Jordan Smith' },
  ])
  assert.equal(normalizePlayerName(' A.J. Brown '), 'ajbrown')
  assert.equal(index.get('ajbrown'), '1')
  assert.equal(index.get(normalizePlayerName('José García')), '2')
  assert.equal(index.has('jordansmith'), false)
})

test('uses the upcoming week and ranks opponents by completed points allowed per game', () => {
  const games = [
    game('1', 1, 'A', 'B', 14, 7),
    game('2', 1, 'C', 'D', 10, 3),
    game('3', 2, 'A', 'C', null, null),
    game('4', 2, 'B', 'D', null, null),
  ]
  const performances = [
    { gameId: '1', team: 'A', group: 'LB', stats: { ...noStats(), soloTackles: 10 } },
    { gameId: '1', team: 'B', group: 'LB', stats: { ...noStats(), soloTackles: 5 } },
    { gameId: '2', team: 'C', group: 'LB', stats: { ...noStats(), soloTackles: 20 } },
    { gameId: '2', team: 'D', group: 'LB', stats: { ...noStats(), soloTackles: 1 } },
  ]

  const matchupData = buildNflMatchups(games, performances, 2026)
  assert.equal(matchupData.week, 2)
  assert.deepEqual(matchupData.teams.A, {
    week: 2,
    opponent: 'C',
    home: true,
    isBye: false,
    pointsAllowed: {
      DL: { pointsAllowedPerGame: 0, rank: 1, rankedTeams: 4, games: 1 },
      LB: { pointsAllowedPerGame: 1.25, rank: 1, rankedTeams: 4, games: 1 },
      DB: { pointsAllowedPerGame: 0, rank: 1, rankedTeams: 4, games: 1 },
    },
  })
  assert.equal(matchupData.teams.C.pointsAllowed.LB.pointsAllowedPerGame, 6.25)
  assert.equal(matchupData.teams.C.pointsAllowed.LB.rank, 2)
})

test('marks bye teams and skips a partially played week when a full future week exists', () => {
  const games = [
    game('1', 1, 'A', 'B', 14, 7),
    game('2', 1, 'C', 'D', 10, 3),
    game('3', 2, 'A', 'C', 0, 0),
    game('4', 2, 'B', 'D', null, null),
    game('5', 3, 'A', 'D', null, null),
    game('6', 3, 'B', 'C', null, null),
  ]

  assert.equal(findNextNflWeek(games, 2026), 3)
})

test('returns no matchup for a completed season with no scheduled weeks remaining', () => {
  const games = [game('1', 1, 'A', 'B', 14, 7)]
  assert.deepEqual(buildNflMatchups(games, [], 2026), { week: null, teams: {} })
})
