export type DefensiveStats = {
  games: number
  soloTackles: number
  assistedTackles: number
  tackles: number
  sacks: number
  sackYards: number
  tacklesForLoss: number
  quarterbackHits: number
  interceptions: number
  interceptionYards: number
  passesDefended: number
  forcedFumbles: number
  fumblesRecovered: number
  fumbleRecoveryYards: number
  safeties: number
  defensiveTouchdowns: number
  missedTackles: number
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
  height: string | null
  weight: number | null
  age: number | null
  college: string | null
  stats: DefensiveStats
}

export type RosterEntry = { player: NflPlayer; slot: string | null }
export type MockTeam = { id: 'you' | 'opponent'; name: string; manager: string; roster: RosterEntry[]; points: number }
export type DraftPick = { number: number; teamId: 'you' | 'opponent'; player: NflPlayer; round: number }
export type LeagueState = {
  id: 'demo'
  season: number
  week: number
  draftStatus: 'scheduled' | 'active' | 'complete'
  nextDraftAt: string
  teams: MockTeam[]
  picks: DraftPick[]
  updatedAt: string
}

export type LeagueAction =
  | { type: 'start-draft' }
  | { type: 'pick'; player: NflPlayer }
  | { type: 'move-player'; playerId: string; slot: string | null }
  | { type: 'release-player'; playerId: string }
  | { type: 'next-week' }
  | { type: 'reset' }
