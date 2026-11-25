import type { DefensiveFormation, LeagueAction, LeagueState, NflPlayer, RosterEntry } from './types'

export function getStarterSlots(formation: DefensiveFormation) {
  if (formation === '3-4') return ['DE1', 'NT', 'DE2', 'OLB1', 'ILB1', 'ILB2', 'OLB2', 'CB1', 'FS', 'SS', 'CB2']
  if (formation === '4-3') return ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'OLB1', 'OLB2', 'CB1', 'FS', 'SS', 'CB2']
  if (formation === '4-4') return ['DE1', 'DT1', 'DT2', 'DE2', 'OLB1', 'ILB1', 'ILB2', 'OLB2', 'CB1', 'FS', 'CB2']
  if (formation === 'nickel') return ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'OLB', 'CB1', 'CB2', 'FS', 'SS', 'NICKEL']
  if (formation === 'dime') return ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'CB1', 'CB2', 'NICKEL', 'DIME', 'FS', 'SS']
  return ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'OLB1', 'OLB2', 'CB1', 'FS', 'SS', 'CB2']
}

export const DEFAULT_FORMATION: DefensiveFormation = '4-3'
export const STARTER_SLOTS = getStarterSlots(DEFAULT_FORMATION)
export const ROSTER_LIMIT = 14

export function nextWednesday(from = new Date()) {
  const date = new Date(from)
  const daysUntilWednesday = (3 - date.getDay() + 7) % 7 || 7
  date.setDate(date.getDate() + daysUntilWednesday)
  date.setHours(19, 0, 0, 0)
  return date.toISOString()
}

export function createInitialLeague(): LeagueState {
  return {
    id: 'demo', season: 2026, week: 11, formation: DEFAULT_FORMATION, draftStatus: 'scheduled', nextDraftAt: nextWednesday(),
    teams: [
      { id: 'you', name: 'Gridiron Guardians', manager: 'You', roster: [], points: 0 },
      { id: 'opponent', name: 'Sunday Storm', manager: 'Auto manager', roster: [], points: 0 },
    ],
    picks: [], history: [], updatedAt: new Date().toISOString(),
  }
}

function teamForPick(pickNumber: number): 'you' | 'opponent' {
  const round = Math.ceil(pickNumber / 2)
  const withinRound = pickNumber % 2 === 1
  return round % 2 === 1 ? (withinRound ? 'you' : 'opponent') : (withinRound ? 'opponent' : 'you')
}

export function compatibleSlot(player: NflPlayer, slot: string) {
  const position = player.position.toUpperCase()
  if (slot === 'FLEX') return true
  if (slot.startsWith('DE')) return ['DE', 'EDGE', 'DL'].includes(position)
  if (slot === 'NT' || slot.startsWith('DT')) return ['DT', 'NT', 'DL'].includes(position)
  if (slot.startsWith('MLB')) return ['MLB', 'LB', 'ILB'].includes(position)
  if (slot.startsWith('ILB')) return ['ILB', 'LB', 'MLB'].includes(position)
  if (slot.startsWith('OLB')) return ['OLB', 'LB', 'EDGE'].includes(position)
  if (slot.startsWith('CB') || slot === 'NICKEL' || slot === 'DIME') return ['CB', 'DB'].includes(position)
  if (slot === 'FS') return ['FS', 'S', 'SAF', 'DB'].includes(position)
  if (slot === 'SS') return ['SS', 'S', 'SAF', 'DB'].includes(position)
  if (slot.startsWith('LB') || slot === 'OLB') return player.group === 'LB'
  return false
}

function firstOpenSlot(player: NflPlayer, roster: RosterEntry[], formation: DefensiveFormation) {
  const taken = new Set(roster.flatMap((entry) => entry.slot ? [entry.slot] : []))
  const slots = getStarterSlots(formation)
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
    team.roster.push({ player, slot: firstOpenSlot(player, team.roster, next.formation ?? DEFAULT_FORMATION) })
    next.picks.push({ number: next.picks.length + 1, teamId, player, round: Math.ceil((next.picks.length + 1) / 2) })
    if (next.picks.length === ROSTER_LIMIT * 2) next.draftStatus = 'complete'
  } else if (action.type === 'set-formation') {
    if (!['3-4', '4-4', '4-3', 'nickel', 'dime', 'tampa-2'].includes(action.formation)) throw new Error('Choose a supported defensive formation.')
    next.formation = action.formation
    const slots = getStarterSlots(action.formation)
    next.teams = next.teams.map((team) => {
      const roster = team.roster.map((entry) => ({ ...entry, slot: null as string | null }))
      const occupied = new Set<string>()
      for (const entry of team.roster) {
        if (entry.slot && slots.includes(entry.slot) && compatibleSlot(entry.player, entry.slot) && !occupied.has(entry.slot)) {
          roster.find((candidate) => candidate.player.id === entry.player.id)!.slot = entry.slot
          occupied.add(entry.slot)
        }
      }
      for (const entry of roster) {
        if (entry.slot) continue
        const slot = slots.find((candidate) => !occupied.has(candidate) && compatibleSlot(entry.player, candidate))
        if (slot) {
          entry.slot = slot
          occupied.add(slot)
        }
      }
      return { ...team, roster }
    })
  } else if (action.type === 'move-player') {
    const team = next.teams.find((entry) => entry.id === 'you')
    const entry = team?.roster.find((item) => item.player.id === action.playerId)
    if (!entry || !team) throw new Error('That player is not on your roster.')
    if (action.slot !== null) {
      const slots = getStarterSlots(next.formation ?? DEFAULT_FORMATION)
      if (!slots.includes(action.slot) || !compatibleSlot(entry.player, action.slot)) throw new Error('That player is not eligible for this starter slot.')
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
    next.history = [...(next.history ?? []), {
      week: next.week,
      teams: structuredClone(next.teams),
      picks: structuredClone(next.picks),
      completedAt: new Date().toISOString(),
    }]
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
