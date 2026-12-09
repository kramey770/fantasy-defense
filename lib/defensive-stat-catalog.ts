import { IDP_SCORING_RULES, type StatAvailability } from './league/scoring.ts'
export type { StatAvailability } from './league/scoring.ts'

export type StatCategory = 'Basic Defensive Statistics' | 'Advanced Defensive Statistics' | 'Team Defensive Statistics' | 'Next Gen Stats'
export type StatType = 'individual' | 'team' | 'derived' | 'next-gen'

export type StatDefinition = {
  id: string
  name: string
  description: string
  category: StatCategory
  subcategory: string
  statType: StatType
  positions: string[]
  enabled: boolean
  availability: StatAvailability
  dataSource: string
  scoringStatus: 'not-configured'
}

type StatGroup = {
  category: StatCategory
  subcategory: string
  positions: string[]
  statType: StatType
  availability: StatAvailability
  dataSource: string
  names: string[]
  description?: string
}

const groups: StatGroup[] = [
  { category: 'Basic Defensive Statistics', subcategory: 'Tackling', positions: ['DL', 'LB', 'CB', 'S'], statType: 'individual', availability: 'UNAVAILABLE', dataSource: 'SportsDataIO', names: ['Solo Tackles', 'Assisted Tackles', 'Combined Tackles', 'Tackles for Loss', 'Tackles for Loss Yards', 'Missed Tackles', 'Special Teams Solo Tackles', 'Special Teams Assisted Tackles', 'Special Teams Combined Tackles'] },
  { category: 'Basic Defensive Statistics', subcategory: 'Pass Rush', positions: ['DL', 'LB'], statType: 'individual', availability: 'UNAVAILABLE', dataSource: 'SportsDataIO', names: ['Sacks', 'Sack Yards', 'Quarterback Hits', 'Quarterback Hurries', 'Quarterback Knockdowns', 'Blitzes', 'Pressures'] },
  { category: 'Basic Defensive Statistics', subcategory: 'Pass Coverage', positions: ['LB', 'CB', 'S'], statType: 'individual', availability: 'UNAVAILABLE', dataSource: 'SportsDataIO', names: ['Interceptions', 'Passes Defended', 'Pass Breakups', 'Batted Passes', 'Defensive Targets', 'Defensive Completions Allowed', 'Completion Percentage Allowed', 'Yards Allowed in Coverage'] },
  { category: 'Basic Defensive Statistics', subcategory: 'Turnovers', positions: ['DL', 'LB', 'CB', 'S'], statType: 'individual', availability: 'UNAVAILABLE', dataSource: 'SportsDataIO', names: ['Forced Fumbles', 'Fumble Recoveries', 'Fumble Recovery Yards', 'Interception Returns', 'Interception Return Yards', 'Interception Return Touchdowns', 'Defensive Return Touchdowns'] },
  { category: 'Basic Defensive Statistics', subcategory: 'Other Defensive Statistics', positions: ['DL', 'LB', 'CB', 'S'], statType: 'individual', availability: 'UNAVAILABLE', dataSource: 'SportsDataIO', names: ['Safeties', 'Defensive Touchdowns', 'Defensive Two-Point Conversions', 'Blocked Field Goals', 'Blocked Extra Points', 'Blocked Punts'] },
  { category: 'Basic Defensive Statistics', subcategory: 'Special Teams Defense', positions: ['DL', 'LB', 'CB', 'S'], statType: 'individual', availability: 'UNAVAILABLE', dataSource: 'SportsDataIO', names: ['Special Teams Forced Fumbles', 'Special Teams Fumble Recoveries', 'Special Teams Blocked Kicks', 'Special Teams Blocked Punts'] },
  { category: 'Advanced Defensive Statistics', subcategory: 'Defensive Yardage Metrics', positions: ['DL', 'LB', 'CB', 'S'], statType: 'derived', availability: 'UNAVAILABLE', dataSource: 'Potential derived metric; formula not configured', names: ['Defensive Yards Prevented', 'Estimated Yards Saved per Tackle', 'Yards Below Expected', 'Expected Yards Allowed', 'Actual Yards Allowed', 'Tackle Efficiency', 'Yards Saved per Defensive Play'] },
  { category: 'Advanced Defensive Statistics', subcategory: 'Pass Rush Efficiency', positions: ['DL', 'LB'], statType: 'derived', availability: 'UNAVAILABLE', dataSource: 'Advanced provider or validated formula required', names: ['Pass Rush Win Rate', 'Pressure Rate', 'Pressure Rate Over Expected', 'Quick Pressure Rate', 'Average Time to Pressure', 'Pressure-to-Sack Conversion Rate', 'Pass Rush Opportunities', 'Pass Rush Efficiency'] },
  { category: 'Advanced Defensive Statistics', subcategory: 'Coverage Efficiency', positions: ['LB', 'CB', 'S'], statType: 'derived', availability: 'UNAVAILABLE', dataSource: 'Advanced provider or validated formula required', names: ['Coverage Targets', 'Completion Rate Allowed', 'Yards per Target Allowed', 'Pass Breakup Rate', 'Coverage Success Rate', 'Coverage Performance Over Expected', 'Average Separation Allowed', 'Coverage Time / Time in Coverage'] },
  { category: 'Advanced Defensive Statistics', subcategory: 'Run Defense Efficiency', positions: ['DL', 'LB', 'S'], statType: 'derived', availability: 'UNAVAILABLE', dataSource: 'Advanced provider or validated formula required', names: ['Run Stop Rate', 'Run Stop Percentage', 'Run Defense Success Rate', 'Run Tackles for Loss Rate', 'Run Defense Opportunities', 'Missed Tackle Rate', 'Run Defense Performance Over Expected'] },
  { category: 'Advanced Defensive Statistics', subcategory: 'Situational Performance', positions: ['DL', 'LB', 'CB', 'S'], statType: 'derived', availability: 'UNAVAILABLE', dataSource: 'Play-by-play provider or validated formula required', names: ['Third-Down Stops', 'Fourth-Down Stops', 'First-Down Prevention', 'Red Zone Stops', 'Goal-Line Stops', 'Conversion Prevention', 'Impact Down Performance', 'Defensive Success Rate'] },
  { category: 'Advanced Defensive Statistics', subcategory: 'General Performance Metrics', positions: ['DL', 'LB', 'CB', 'S'], statType: 'derived', availability: 'UNAVAILABLE', dataSource: 'Advanced provider or validated formula required', names: ['Defensive Snaps', 'Defensive Snap Percentage', 'Defensive Opportunities', 'Plays Impacted', 'Individual Defensive Impact', 'Defensive Efficiency Rating'] },
  { category: 'Team Defensive Statistics', subcategory: 'Defensive Line (DL)', positions: ['DL'], statType: 'team', availability: 'UNAVAILABLE', dataSource: 'Team event; future attribution rules only', description: 'Team event reserved for future attribution rules. It is not credited to individual players automatically.', names: ['Third-Down Run Stops', 'Fourth-Down Run Stops', 'Runs Stopped Behind the Line of Scrimmage', 'Short-Yardage Run Stops', 'Goal-Line Run Stops', 'Team Tackles for Loss', 'Team Run Stops', 'Team Run Defense Successes', 'Run Plays Prevented from Reaching the First-Down Marker'] },
  { category: 'Team Defensive Statistics', subcategory: 'Linebackers (LB)', positions: ['LB'], statType: 'team', availability: 'UNAVAILABLE', dataSource: 'Team event; future attribution rules only', description: 'Team event reserved for future attribution rules. It is not credited to individual players automatically.', names: ['Third-Down Run Stops', 'Fourth-Down Run Stops', 'Third-Down Pass Stops', 'Fourth-Down Pass Stops', 'Short-Yardage Run Stops', 'Goal-Line Stops', 'Team Run Stops', 'Team Coverage Stops', 'First-Down Prevention', 'Red Zone Stops'] },
  { category: 'Team Defensive Statistics', subcategory: 'Defensive Backs (DB)', positions: ['CB', 'S'], statType: 'team', availability: 'UNAVAILABLE', dataSource: 'Team event; future attribution rules only', description: 'Team event reserved for future attribution rules. It is not credited to individual players automatically.', names: ['Third-Down Pass Stops', 'Fourth-Down Pass Stops', 'Incomplete Passes on Third Down', 'Incomplete Passes on Fourth Down', 'Passes Prevented from Reaching the First-Down Marker', 'Coverage Stops', 'Red Zone Pass Stops', 'Goal-Line Pass Stops', 'Team Interceptions', 'Team Pass Breakups'] },
  { category: 'Team Defensive Statistics', subcategory: 'Pass Rush / Defensive Front', positions: ['DL', 'LB'], statType: 'team', availability: 'UNAVAILABLE', dataSource: 'Team event; future attribution rules only', description: 'Team event reserved for future attribution rules. It is not credited to individual players automatically.', names: ['Third-Down Sacks', 'Fourth-Down Sacks', 'Third-Down Pressures', 'Fourth-Down Pressures', 'Quarterback Disruptions', 'Team Sacks', 'Team Quarterback Hits', 'Team Quarterback Hurries'] },
  { category: 'Team Defensive Statistics', subcategory: 'Entire Defensive Unit', positions: ['DL', 'LB', 'CB', 'S'], statType: 'team', availability: 'UNAVAILABLE', dataSource: 'Team event; future attribution rules only', description: 'Team outcome reserved for future attribution rules. It is not credited to individual players automatically.', names: ['Three-and-Outs Forced', 'Turnovers Forced', 'Turnovers on Downs', 'Defensive Safeties', 'Defensive Touchdowns', 'Opponent Scoring Drives Prevented', 'Red Zone Scoring Stops', 'Fourth-Down Stops', 'Defensive Stops'] },
  { category: 'Next Gen Stats', subcategory: 'Defensive Line / Edge Rushers', positions: ['DL'], statType: 'next-gen', availability: 'UNAVAILABLE', dataSource: 'Next Gen Stats; not supplied by the current integration', names: ['Pass Rush Win Rate', 'Pressure Probability', 'Pressure Rate Over Expected', 'Average Time to Pressure', 'Quick Pressure Rate', 'Double-Team Rate', 'Pass Rush Matchup Win Rate', 'Run Stop Performance', 'Blocker Separation / Block-Shedding Performance', 'Run Stop Probability'] },
  { category: 'Next Gen Stats', subcategory: 'Linebackers', positions: ['LB'], statType: 'next-gen', availability: 'UNAVAILABLE', dataSource: 'Next Gen Stats; not supplied by the current integration', names: ['Run Stop Performance', 'Run Defense Performance Over Expected', 'Coverage Performance', 'Coverage Targets', 'Completion Probability Allowed', 'Receiver Separation Allowed', 'Tackling Efficiency', 'Pursuit Speed', 'Closing Speed', 'Run Gap Responsibility'] },
  { category: 'Next Gen Stats', subcategory: 'Cornerbacks', positions: ['CB'], statType: 'next-gen', availability: 'UNAVAILABLE', dataSource: 'Next Gen Stats; not supplied by the current integration', names: ['Completion Probability Allowed', 'Completion Percentage Over Expected', 'Average Separation Allowed', 'Target Rate', 'Coverage Performance Over Expected', 'Pass Breakup Performance', 'Coverage Responsibility', 'Yards Allowed in Coverage', 'Expected Points Allowed in Coverage'] },
  { category: 'Next Gen Stats', subcategory: 'Safeties', positions: ['S'], statType: 'next-gen', availability: 'UNAVAILABLE', dataSource: 'Next Gen Stats; not supplied by the current integration', names: ['Coverage Performance', 'Completion Probability Allowed', 'Average Separation Allowed', 'Deep Coverage Performance', 'Coverage Responsibility', 'Pursuit Speed', 'Closing Speed', 'Run Support Performance', 'Expected Points Allowed'] },
  { category: 'Next Gen Stats', subcategory: 'General Player Tracking', positions: ['DL', 'LB', 'CB', 'S'], statType: 'next-gen', availability: 'UNAVAILABLE', dataSource: 'Next Gen Stats tracking; not supplied by the current integration', names: ['Player Speed', 'Maximum Speed', 'Acceleration', 'Deceleration', 'Closing Speed', 'Distance Traveled', 'Distance to Ball Carrier', 'Pursuit Angle', 'Player Position / Alignment', 'Movement and Tracking Data'] },
  { category: 'Next Gen Stats', subcategory: 'Composite Next Gen Performance Score', positions: ['DL', 'LB', 'CB', 'S'], statType: 'next-gen', availability: 'UNAVAILABLE', dataSource: 'Placeholder only; position-specific formula not configured', description: 'Potential position-specific postgame score. The proposed five tiers are not active and no calculation is configured.', names: ['Next Gen Performance Rating'] },
]

const catalogScoringKeys: Record<string, string> = {
  'Solo Tackles': 'soloTackles',
  'Assisted Tackles': 'assistedTackles',
  'Combined Tackles': 'tackles',
  'Tackles for Loss': 'tacklesForLoss',
  'Tackles for Loss Yards': 'tacklesForLossYards',
  'Missed Tackles': 'missedTackles',
  'Special Teams Solo Tackles': 'specialTeamsTackles',
  'Special Teams Assisted Tackles': 'specialTeamsAssistedTackles',
  Sacks: 'sacks',
  'Sack Yards': 'sackYards',
  'Quarterback Hits': 'quarterbackHits',
  'Quarterback Hurries': 'quarterbackHurries',
  'Quarterback Knockdowns': 'quarterbackKnockdowns',
  Blitzes: 'blitzes',
  'Batted Passes': 'battedPasses',
  Interceptions: 'interceptions',
  'Passes Defended': 'passesDefended',
  'Defensive Targets': 'defensiveTargets',
  'Defensive Completions Allowed': 'defensiveCompletionsAllowed',
  'Forced Fumbles': 'forcedFumbles',
  'Fumble Recoveries': 'fumblesRecovered',
  'Interception Returns': 'interceptionReturns',
  'Interception Return Yards': 'interceptionYards',
  'Interception Return Touchdowns': 'interceptionReturnTouchdowns',
  Safeties: 'safeties',
  'Defensive Touchdowns': 'defensiveTouchdowns',
  'Special Teams Forced Fumbles': 'specialTeamsForcedFumbles',
  'Special Teams Fumble Recoveries': 'specialTeamsFumbleRecoveries',
}
const unverifiedCatalogStats = new Set([
  'Pass Breakups',
  'Interception Returns',
  'Defensive Return Touchdowns',
  'Blocked Field Goals',
  'Blocked Extra Points',
  'Blocked Punts',
  'Special Teams Blocked Kicks',
  'Special Teams Blocked Punts',
])

function catalogAvailability(group: StatGroup, name: string): StatAvailability {
  if (group.category === 'Advanced Defensive Statistics' && name === 'Defensive Snaps') return 'AVAILABLE'
  if (group.category !== 'Basic Defensive Statistics' || group.statType !== 'individual') return group.availability
  const key = catalogScoringKeys[name]
  const rule = key ? IDP_SCORING_RULES.find((candidate) => candidate.key === key) : undefined
  if (rule) return rule.availability
  return unverifiedCatalogStats.has(name) ? 'UNVERIFIED' : group.availability
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export const defensiveStatCatalog: StatDefinition[] = groups.flatMap((group) => group.names.map((name) => ({
  id: `${slug(group.category)}-${slug(group.subcategory)}-${slug(name)}`,
  name,
  description: group.description ?? (group.statType === 'individual'
    ? `Counts ${name.toLowerCase()} recorded for this player. A zero is shown only when the source feed provides a season line.`
    : group.statType === 'derived'
      ? `Potential metric for ${name.toLowerCase()}. No formula or fantasy scoring value has been configured.`
      : `Postgame tracking metric for ${name.toLowerCase()}. Values appear only when a supported data source provides them.`),
  category: group.category,
  subcategory: group.subcategory,
  statType: group.statType,
  positions: group.positions,
  enabled: true,
  availability: catalogAvailability(group, name),
  dataSource: group.dataSource,
  scoringStatus: 'not-configured',
})))

export const catalogCategories: StatCategory[] = [
  'Basic Defensive Statistics',
  'Advanced Defensive Statistics',
  'Team Defensive Statistics',
  'Next Gen Stats',
]
