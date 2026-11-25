import type { DefensiveStats } from './types'

export const IDP_SCORING_RULES = [
  { category: 'TACKLES', label: 'Solo tackle', key: 'soloTackles', points: 1.25 },
  { category: 'TACKLES', label: 'Assisted tackle', key: 'assistedTackles', points: 0.75 },
  { category: 'TACKLES', label: 'Tackle for loss', key: 'tacklesForLoss', points: 1.5 },
  { category: 'TACKLES', label: 'Missed tackle', key: 'missedTackles', points: -0.5 },
  { category: 'QUARTERBACK PRESSURE', label: 'Sack', key: 'sacks', points: 4 },
  { category: 'QUARTERBACK PRESSURE', label: 'QB hit', key: 'quarterbackHits', points: 1.5 },
  { category: 'QUARTERBACK PRESSURE', label: 'QB hurry', key: 'quarterbackHurries', points: 1 },
  { category: 'QUARTERBACK PRESSURE', label: 'QB knockdown', key: 'quarterbackKnockdowns', points: 1.5 },
  { category: 'QUARTERBACK PRESSURE', label: 'Batted pass', key: 'battedPasses', points: 1.5 },
  { category: 'TURNOVERS', label: 'Interception', key: 'interceptions', points: 5 },
  { category: 'TURNOVERS', label: 'Forced fumble', key: 'forcedFumbles', points: 3 },
  { category: 'TURNOVERS', label: 'Fumble recovery', key: 'fumblesRecovered', points: 3 },
  { category: 'PASS DEFENSE', label: 'Pass defended', key: 'passesDefended', points: 2.5 },
  { category: 'PASS DEFENSE', label: 'Defensive target', key: 'defensiveTargets', points: 0 },
  { category: 'PASS DEFENSE', label: 'Defensive completion allowed', key: 'defensiveCompletionsAllowed', points: -0.25 },
  { category: 'DEFENSIVE SCORING', label: 'Defensive touchdown', key: 'defensiveTouchdowns', points: 6 },
  { category: 'DEFENSIVE SCORING', label: 'Interception return touchdown bonus', key: 'interceptionReturnTouchdowns', points: 6 },
  { category: 'DEFENSIVE SCORING', label: 'Safety', key: 'safeties', points: 5 },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams tackle', key: 'specialTeamsTackles', points: 0.75 },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams assisted tackle', key: 'specialTeamsAssistedTackles', points: 0.5 },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Blocked kick/punt', key: 'blockedKicksPunts', points: 3 },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams forced fumble', key: 'specialTeamsForcedFumbles', points: 3 },
  { category: 'SPECIAL TEAMS DEFENSE', label: 'Special teams fumble recovery', key: 'specialTeamsFumbleRecoveries', points: 2 },
  { category: 'RETURN CONTRIBUTIONS', label: 'Interception return yards (per yard)', key: 'interceptionYards', points: 0.1 },
  { category: 'RETURN CONTRIBUTIONS', label: 'Interception return', key: 'interceptionReturns', points: 0.5 },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Blitz', key: 'blitzes', points: 0 },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Combined tackles (duplicate)', key: 'tackles', points: 0 },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Sack yards', key: 'sackYards', points: 0 },
  { category: 'OTHER INDIVIDUAL STATS', label: 'Tackle for loss yards', key: 'tacklesForLossYards', points: 0 },
] as const

export const DEFAULT_LEAGUE_SCORING = Object.fromEntries(
  IDP_SCORING_RULES.map(({ key, points }) => [key, points]),
) as Record<(typeof IDP_SCORING_RULES)[number]['key'], number>

export function calculateLeagueIdpPoints(stats: DefensiveStats, scoring: Record<string, number>) {
  return IDP_SCORING_RULES.reduce((total, { key }) => {
    return total + (stats[key] ?? 0) * (scoring[key] ?? DEFAULT_LEAGUE_SCORING[key])
  }, 0)
}
