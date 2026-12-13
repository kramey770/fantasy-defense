export type DefensiveStats = {
  games: number
  soloTackles: number
  assistedTackles: number
  tackles: number
  sacks: number
  sackYards: number
  tacklesForLoss: number
  tacklesForLossYards: number
  defensiveSnaps: number
  quarterbackHits: number
  quarterbackHurries: number
  quarterbackKnockdowns: number
  battedPasses: number
  interceptions: number
  interceptionYards: number
  interceptionReturnTouchdowns: number
  interceptionReturns: number
  passesDefended: number
  defensiveTargets: number
  defensiveCompletionsAllowed: number
  forcedFumbles: number
  fumblesRecovered: number
  fumbleRecoveryYards: number
  safeties: number
  defensiveTouchdowns: number
  missedTackles: number
  specialTeamsTackles: number
  specialTeamsAssistedTackles: number
  blockedKicksPunts: number
  specialTeamsForcedFumbles: number
  specialTeamsFumbleRecoveries: number
  blitzes: number
}

export type DefensivePositionGroup = 'DL' | 'LB' | 'DB'
export type DefensiveFormation = '3-4' | '4-4' | '4-3' | 'nickel' | 'dime' | 'tampa-2'

export type WeeklyPlayerStats = {
  week: number
  opponent: string | null
  gameId?: string | null
  gameDate?: string | null
  stats: DefensiveStats
}

export type PlayerGameStatLine = {
  playerId: string
  season: number
  week: number
  gameId: string
  gameDate: string | null
  opponent: string | null
  played: boolean
  providerUpdatedAt: string | null
  stats: DefensiveStats
}

export type PositionMatchupRating = {
  pointsAllowedPerGame: number | null
  rank: number | null
  rankedTeams: number
  games: number
}

export type NflTeamMatchup = {
  week: number
  opponent: string | null
  home: boolean | null
  isBye: boolean
  pointsAllowed: Partial<Record<DefensivePositionGroup, PositionMatchupRating>>
}

export type NflMatchupData = {
  week: number | null
  teams: Record<string, NflTeamMatchup>
}

export type NflPlayer = {
  id: string
  name: string
  team: string
  position: string
  group: 'DL' | 'LB' | 'DB'
  number: number | null
  injuryStatus: string
  headshot: string | null
  headshotWithBackground?: string | null
  headshotNoBackground?: string | null
  sleeperPlayerId?: string | null
  height: string | null
  weight: number | null
  age: number | null
  college: string | null
  stats: DefensiveStats
  weeklyStats?: WeeklyPlayerStats[]
}

export type RosterEntry = { player: NflPlayer; slot: string | null }
export type MockTeam = { id: 'you' | 'opponent'; name: string; manager: string; roster: RosterEntry[]; points: number; primaryColor?: string; secondaryColor?: string }
export type DraftPick = { number: number; teamId: 'you' | 'opponent'; player: NflPlayer; round: number }
export type WeeklyLeagueHistory = {
  week: number
  teams: MockTeam[]
  picks: DraftPick[]
  completedAt: string
}
export type LeagueState = {
  id: 'demo'
  season: number
  week: number
  formation?: DefensiveFormation
  draftStatus: 'scheduled' | 'active' | 'complete'
  nextDraftAt: string
  teams: MockTeam[]
  picks: DraftPick[]
  history?: WeeklyLeagueHistory[]
  updatedAt: string
}

export type LeagueAction =
  | { type: 'start-draft' }
  | { type: 'pick'; player: NflPlayer }
  | { type: 'set-formation'; formation: DefensiveFormation }
  | { type: 'move-player'; playerId: string; slot: string | null }
  | { type: 'release-player'; playerId: string }
  | { type: 'next-week' }
  | { type: 'reset' }
