import type { DefensiveStats } from './types'

export type StatAvailability = 'AVAILABLE' | 'UNAVAILABLE' | 'UNVERIFIED'

export const IDP_SCORING_RULES = [
  { category: 'TACKLES', label: 'Solo tackle', short: 'SOLO', key: 'soloTackles', points: 1.25, availability: 'AVAILABLE', sourceFields: ['SoloTackles'] },
  { category: 'TACKLES', label: 'Assisted tackle', short: 'AST', key: 'assistedTackles', points: 0.75, availability: 'AVAILABLE', sourceFields: ['AssistedTackles'] },
  { category: 'TACKLES', label: 'Tackle for loss', short: 'TFL', key: 'tacklesForLoss', points: 1.5, availability: 'AVAILABLE', sourceFields: ['TacklesForLoss'] },
  { category: 'TACKLES', label: 'Missed tackle', short: 'MTKL', key: 'missedTackles', points: -0.5, availability: 'UNAVAILABLE', sourceFields: ['MissedTackles'] },
  { category: 'QUARTERBACK PRESSURE', label: 'Sack', short: 'SACK', key: 'sacks', points: 4, availability: 'AVAILABLE', sourceFields: ['Sacks'] },
  { category: 'QUARTERBACK PRESSURE', label: 'QB hit', short: 'QB HIT', key: 'quarterbackHits', points: 1.5, availability: 'AVAILABLE', sourceFields: ['QuarterbackHits', 'QBHits'] },
  { category: 'QUARTERBACK PRESSURE', label: 'QB hurry', short: 'QB HURRY', key: 'quarterbackHurries', points: 1, availability: 'UNAVAILABLE', sourceFields: ['QuarterbackHurries', 'QBHurries'] },
  { category: 'QUARTERBACK PRESSURE', label: 'QB knockdown', short: 'QB KD', key: 'quarterbackKnockdowns', points: 1.5, availability: 'UNAVAILABLE', sourceFields: ['QuarterbackKnockdowns', 'QBKnockdowns'] },
  { category: 'QUARTERBACK PRESSURE', label: 'Batted pass', short: 'BAT', key: 'battedPasses', points: 1.5, availability: 'UNAVAILABLE', sourceFields: ['BattedPasses'] },
  { category: 'TURNOVERS', label: 'Interception', short: 'INT', key: 'interceptions', points: 5, availability: 'AVAILABLE', sourceFields: ['Interceptions'] },
  { category: 'TURNOVERS', label: 'Forced fumble', short: 'FF', key: 'forcedFumbles', points: 3, availability: 'AVAILABLE', sourceFields: ['FumblesForced', 'ForcedFumbles'] },
  { category: 'TURNOVERS', label: 'Fumble recovery', short: 'FR', key: 'fumblesRecovered', points: 3, availability: 'AVAILABLE', sourceFields: ['FumblesRecovered'] },
  { category: 'PASS DEFENSE', label: 'Pass defended', short: 'PD', key: 'passesDefended', points: 2.5, availability: 'AVAILABLE', sourceFields: ['PassesDefended'] },
  { category: 'PASS DEFENSE', label: 'Defensive target', short: 'TGT', key: 'defensiveTargets', points: 0, availability: 'UNAVAILABLE', sourceFields: ['DefensiveTargets'] },
  { category: 'PASS DEFENSE', label: 'Defensive completion allowed', short: 'COMP ALW', key: 'defensiveCompletionsAllowed', points: -0.25, availability: 'UNAVAILABLE', sourceFields: ['DefensiveCompletionsAllowed'] },
  { category: 'DEFENSIVE SCORING', label: 'Defensive touchdown', short: 'TD', key: 'defensiveTouchdowns', points: 6, availability: 'AVAILABLE', sourceFields: ['DefensiveTouchdowns'] },
  { category: 'DEFENSIVE SCORING', label: 'Interception return touchdown bonus', short: 'INT TD', key: 'interceptionReturnTouchdowns', points: 6, availability: 'AVAILABLE', sourceFields: ['InterceptionReturnTouchdowns'] },
  { category: 'DEFENSIVE SCORING', label: 'Safety', short: 'SFTY', key: 'safeties', points: 5, availability: 'AVAILABLE', sourceFields: ['Safeties'] },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams tackle', short: 'ST TKL', key: 'specialTeamsTackles', points: 0.75, availability: 'AVAILABLE', sourceFields: ['SpecialTeamsSoloTackles'] },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams assisted tackle', short: 'ST AST', key: 'specialTeamsAssistedTackles', points: 0.5, availability: 'AVAILABLE', sourceFields: ['SpecialTeamsAssistedTackles'] },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Blocked kick/punt', short: 'BLK', key: 'blockedKicksPunts', points: 3, availability: 'UNVERIFIED', sourceFields: ['BlockedKicks', 'BlockedPunts'] },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams forced fumble', short: 'ST FF', key: 'specialTeamsForcedFumbles', points: 3, availability: 'AVAILABLE', sourceFields: ['SpecialTeamsFumblesForced'] },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams fumble recovery', short: 'ST FR', key: 'specialTeamsFumbleRecoveries', points: 2, availability: 'AVAILABLE', sourceFields: ['SpecialTeamsFumblesRecovered'] },
  { category: 'RETURN CONTRIBUTIONS', label: 'Interception return yards (per yard)', short: 'INT YDS', key: 'interceptionYards', points: 0.1, availability: 'AVAILABLE', sourceFields: ['InterceptionReturnYards'] },
  { category: 'RETURN CONTRIBUTIONS', label: 'Interception return', short: 'INT RET', key: 'interceptionReturns', points: 0.5, availability: 'UNVERIFIED', sourceFields: ['InterceptionReturns', 'Interceptions'] },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Blitz', short: 'BLITZ', key: 'blitzes', points: 0, availability: 'UNAVAILABLE', sourceFields: ['Blitzes'] },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Combined tackles (duplicate)', short: 'TKL', key: 'tackles', points: 0, availability: 'AVAILABLE', sourceFields: ['SoloTackles', 'AssistedTackles'] },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Sack yards', short: 'SCK YDS', key: 'sackYards', points: 0, availability: 'AVAILABLE', sourceFields: ['SackYards'] },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Tackle for loss yards', short: 'TFL YDS', key: 'tacklesForLossYards', points: 0, availability: 'UNAVAILABLE', sourceFields: ['TacklesForLossYards'] },
] as const

export type IdpScoringRule = (typeof IDP_SCORING_RULES)[number]
export type ScoringStatKey = IdpScoringRule['key']
export const AVAILABLE_PLAYER_STATS = IDP_SCORING_RULES.filter((rule) => rule.availability === 'AVAILABLE')
export const LEAGUE_SCORING_ENABLE_PREFIX = 'enabled:'

export function leagueScoringEnableKey(key: ScoringStatKey) {
  return `${LEAGUE_SCORING_ENABLE_PREFIX}${key}`
}

export function getEnabledPlayerStatKeys(scoring: Record<string, number> | undefined) {
  return AVAILABLE_PLAYER_STATS
    .filter((rule) => scoring?.[leagueScoringEnableKey(rule.key)] !== 0)
    .map(({ key }) => key)
}

export function buildLeagueScoringSettings(
  values: Record<string, number>,
  enabledStatKeys: readonly string[],
) {
  const enabled = new Set(enabledStatKeys)
  return {
    ...Object.fromEntries(IDP_SCORING_RULES.map(({ key }) => [key, values[key]])),
    ...Object.fromEntries(AVAILABLE_PLAYER_STATS.map(({ key }) => [
      leagueScoringEnableKey(key),
      enabled.has(key) ? 1 : 0,
    ])),
  }
}

export const DEFAULT_LEAGUE_SCORING = Object.fromEntries(
  IDP_SCORING_RULES.map(({ key, points }) => [key, points]),
) as Record<(typeof IDP_SCORING_RULES)[number]['key'], number>

export function calculateLeagueIdpPoints(stats: DefensiveStats, scoring: Record<string, number>) {
  return IDP_SCORING_RULES.reduce((total, { key }) => {
    if (scoring[leagueScoringEnableKey(key)] === 0) return total
    return total + (stats[key] ?? 0) * (scoring[key] ?? DEFAULT_LEAGUE_SCORING[key])
  }, 0)
}
