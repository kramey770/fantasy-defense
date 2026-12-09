import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AVAILABLE_PLAYER_STATS,
  buildLeagueScoringSettings,
  calculateLeagueIdpPoints,
  DEFAULT_LEAGUE_SCORING,
  getEnabledPlayerStatKeys,
  IDP_SCORING_RULES,
} from './scoring.ts'

const emptyStats = {
  games: 1, soloTackles: 0, assistedTackles: 0, tackles: 0, sacks: 0, sackYards: 0,
  tacklesForLoss: 0, tacklesForLossYards: 0, quarterbackHits: 0, quarterbackHurries: 0,
  quarterbackKnockdowns: 0, battedPasses: 0, interceptions: 0, interceptionYards: 0,
  interceptionReturnTouchdowns: 0, interceptionReturns: 0, passesDefended: 0, defensiveTargets: 0,
  defensiveCompletionsAllowed: 0, forcedFumbles: 0, fumblesRecovered: 0, fumbleRecoveryYards: 0,
  safeties: 0, defensiveTouchdowns: 0, missedTackles: 0, specialTeamsTackles: 0,
  specialTeamsAssistedTackles: 0, blockedKicksPunts: 0, specialTeamsForcedFumbles: 0,
  specialTeamsFumbleRecoveries: 0, blitzes: 0,
}

test('uses V1.1 default IDP scoring when a league has not customized a stat', () => {
  assert.equal(calculateLeagueIdpPoints({ ...emptyStats, soloTackles: 2, sacks: 1 }, {}), 6.5)
})

test('applies saved league scoring overrides when calculating weekly points', () => {
  assert.equal(calculateLeagueIdpPoints({ ...emptyStats, soloTackles: 2, sacks: 1 }, { soloTackles: 3, sacks: 5 }), 11)
})

test('scores the full V1.1 stat set, including negative values and zero-point duplicates', () => {
  const stats = {
    ...emptyStats,
    soloTackles: 1,
    assistedTackles: 1,
    tacklesForLoss: 1,
    missedTackles: 1,
    quarterbackHurries: 1,
    defensiveCompletionsAllowed: 1,
    interceptionReturnTouchdowns: 1,
    interceptionReturns: 1,
    interceptionYards: 10,
    tackles: 20,
  }
  assert.equal(calculateLeagueIdpPoints(stats, {}), 11.25)
})

test('applies every V1.1 allocation once when all listed stats occur once', () => {
  const stats = {
    ...emptyStats,
    ...Object.fromEntries(IDP_SCORING_RULES.map(({ key }) => [key, 1])),
  }
  assert.equal(calculateLeagueIdpPoints(stats, {}), 52.6)
})

test('only feed-confirmed stats are eligible for compact player rows', () => {
  assert.deepEqual(AVAILABLE_PLAYER_STATS.map(({ key }) => key), [
    'soloTackles', 'assistedTackles', 'tacklesForLoss', 'sacks', 'quarterbackHits',
    'interceptions', 'forcedFumbles', 'fumblesRecovered', 'passesDefended',
    'defensiveTouchdowns', 'interceptionReturnTouchdowns', 'safeties',
    'specialTeamsTackles', 'specialTeamsAssistedTackles', 'specialTeamsForcedFumbles',
    'specialTeamsFumbleRecoveries', 'interceptionYards', 'tackles', 'sackYards',
  ])
  assert.equal(IDP_SCORING_RULES.find(({ key }) => key === 'blockedKicksPunts')?.availability, 'UNVERIFIED')
  assert.equal(IDP_SCORING_RULES.find(({ key }) => key === 'quarterbackHurries')?.availability, 'UNAVAILABLE')
})

test('league stat selection controls scoring and compact rows without changing point values', () => {
  const selected = buildLeagueScoringSettings(DEFAULT_LEAGUE_SCORING, ['sacks', 'interceptions'])
  assert.deepEqual(getEnabledPlayerStatKeys(selected), ['sacks', 'interceptions'])
  assert.equal(calculateLeagueIdpPoints({ ...emptyStats, sacks: 1 }, selected), 4)
  assert.equal(selected.sacks, DEFAULT_LEAGUE_SCORING.sacks)
  assert.equal(calculateLeagueIdpPoints({ ...emptyStats, sacks: 1 }, { ...selected, 'enabled:sacks': 0 }), 0)
  assert.equal(calculateLeagueIdpPoints({ ...emptyStats, sacks: 1 }, { sacks: 7 }), 7)
})

test('legacy league settings default newly available display categories to enabled', () => {
  assert.deepEqual(getEnabledPlayerStatKeys({ sacks: 4 }), AVAILABLE_PLAYER_STATS.map(({ key }) => key))
})
