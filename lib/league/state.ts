import type { LeagueAction, LeagueState, NflPlayer, RosterEntry } from './types'

export const STARTER_SLOTS = ['DL1', 'DL2', 'LB1', 'LB2', 'LB3', 'DB1', 'DB2', 'DB3', 'FLEX'] as const
export const ROSTER_LIMIT = 14

function nextWednesday(from = new Date()) {
  const date = new Date(from)
  const daysUntilWednesday = (3 - date.getDay() + 7) % 7 || 7
  date.setDate(date.getDate() + daysUntilWednesday)
  date.setHours(19, 0, 0, 0)
  return date.toISOString()
}

export function createInitialLeague(): LeagueState {
  return {
    id: 'demo', season: 2026, week: 11, draftStatus: 'scheduled', nextDraftAt: nextWednesday(),
    teams: [
      { id: 'you', name: 'Gridiron Guardians', manager: 'You', roster: [], points: 0 },
      { id: 'opponent', name: 'Sunday Storm', manager: 'Auto manager', roster: [], points: 0 },
    ],
    picks: [], updatedAt: new Date().toISOString(),
  }
}

function teamForPick(pickNumber: number): 'you' | 'opponent' {
  const round = Math.ceil(pickNumber / 2)
  const withinRound = pickNumber % 2 === 1
  return round % 2 === 1 ? (withinRound ? 'you' : 'opponent') : (withinRound ? 'opponent' : 'you')
}

function compatibleSlot(player: NflPlayer, slot: string) {
  if (slot === 'FLEX') return true
  if (slot.startsWith('DL')) return player.group === 'DL'
  if (slot.startsWith('LB')) return player.group === 'LB'
  if (slot.startsWith('DB')) return player.group === 'DB'
  return false
}

function firstOpenSlot(player: NflPlayer, roster: RosterEntry[]) {
  const taken = new Set(roster.flatMap((entry) => entry.slot ? [entry.slot] : []))
  const slots = [...STARTER_SLOTS].sort((a, b) => (a === 'FLEX' ? 1 : 0) - (b === 'FLEX' ? 1 : 0))
  return slots.find((slot) => !taken.has(slot) && compatibleSlot(player, slot)) ?? null
}

export function applyLeagueAction(state: LeagueState, action: LeagueAction): LeagueState {
  const next = structuredClone(state)
  if (action.type === 'reset') return createInitialLeague()

  if (action.type === 'start-draft') {
    if (next.draftStatus === 'scheduled') next.draftStatus = 'active'
  } else if (action.type === 'pick') {
    if (next.draftStatus !== 'active') throw new Error('Start the weekly draft before making a pick.')
    if (next.picks.length >= ROSTER_LIMIT * 2) throw new Error('This week’s draft is complete.')
    if (!action.player?.id || !action.player.name || !['DL', 'LB', 'DB'].includes(action.player.group)) throw new Error('Choose a valid NFL defender.')
    if (next.picks.some((pick) => pick.player.id === action.player.id)) throw new Error('That defender has already been drafted.')
    const teamId = teamForPick(next.picks.length + 1)
    const team = next.teams.find((entry) => entry.id === teamId)
    if (!team || team.roster.length >= ROSTER_LIMIT) throw new Error('That roster is full.')
    const player = action.player
    team.roster.push({ player, slot: firstOpenSlot(player, team.roster) })
    next.picks.push({ number: next.picks.length + 1, teamId, player, round: Math.ceil((next.picks.length + 1) / 2) })
    if (next.picks.length === ROSTER_LIMIT * 2) next.draftStatus = 'complete'
  } else if (action.type === 'move-player') {
    const team = next.teams.find((entry) => entry.id === 'you')
    const entry = team?.roster.find((item) => item.player.id === action.playerId)
    if (!entry || !team) throw new Error('That player is not on your roster.')
    if (action.slot !== null) {
      if (!(STARTER_SLOTS as readonly string[]).includes(action.slot) || !compatibleSlot(entry.player, action.slot)) throw new Error('That player is not eligible for this starter slot.')
      const slotTaken = team.roster.some((item) => item.slot === action.slot && item.player.id !== action.playerId)
      if (slotTaken) throw new Error('That starter slot is already occupied.')
    }
    entry.slot = action.slot
  } else if (action.type === 'release-player') {
    const team = next.teams.find((entry) => entry.id === 'you')
    if (!team || !team.roster.some((item) => item.player.id === action.playerId)) throw new Error('That player is not on your roster.')
    team.roster = team.roster.filter((item) => item.player.id !== action.playerId)
  } else if (action.type === 'next-week') {
    if (next.draftStatus !== 'complete') throw new Error('Finish this week’s draft before advancing the league.')
    if (next.week >= 18) throw new Error('The 2026 regular season is complete.')
    next.week += 1
    next.draftStatus = 'scheduled'
    next.nextDraftAt = nextWednesday()
    next.teams = next.teams.map((team) => ({ ...team, roster: [], points: 0 }))
    next.picks = []
  }

  next.updatedAt = new Date().toISOString()
  return next
}

export function getNextPickTeam(state: LeagueState) {
  return teamForPick(state.picks.length + 1)
}
