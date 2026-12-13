import type { DefensiveFormation, DefensivePositionGroup, LeagueAction, LeagueState, NflPlayer, RosterEntry } from './types'

type FormationSlot = { group: DefensivePositionGroup; positions: readonly string[] }

const SLOT_DEFINITIONS = {
  DE1: { group: 'DL', positions: ['DE', 'EDGE', 'DL'] },
  DE2: { group: 'DL', positions: ['DE', 'EDGE', 'DL'] },
  DT1: { group: 'DL', positions: ['DT', 'NT', 'DL'] },
  DT2: { group: 'DL', positions: ['DT', 'NT', 'DL'] },
  NT: { group: 'DL', positions: ['NT', 'DT', 'DL'] },
  MLB: { group: 'LB', positions: ['MLB', 'ILB', 'LB'] },
  ILB1: { group: 'LB', positions: ['ILB', 'MLB', 'LB'] },
  ILB2: { group: 'LB', positions: ['ILB', 'MLB', 'LB'] },
  OLB: { group: 'LB', positions: ['OLB', 'LB', 'EDGE'] },
  OLB1: { group: 'LB', positions: ['OLB', 'LB', 'EDGE'] },
  OLB2: { group: 'LB', positions: ['OLB', 'LB', 'EDGE'] },
  CB1: { group: 'DB', positions: ['CB', 'DB'] },
  CB2: { group: 'DB', positions: ['CB', 'DB'] },
  CB3: { group: 'DB', positions: ['CB', 'DB'] },
  CB4: { group: 'DB', positions: ['CB', 'DB'] },
  FS: { group: 'DB', positions: ['FS', 'S', 'SAF', 'DB'] },
  SS: { group: 'DB', positions: ['SS', 'S', 'SAF', 'DB'] },
  NICKEL: { group: 'DB', positions: ['CB', 'DB'] },
} satisfies Record<string, FormationSlot>

type FormationSlotId = keyof typeof SLOT_DEFINITIONS

function isFormationSlot(slot: string): slot is FormationSlotId {
  return Object.hasOwn(SLOT_DEFINITIONS, slot)
}

const FORMATION_SLOTS: Record<DefensiveFormation, readonly FormationSlotId[]> = {
  '3-4': ['DE1', 'NT', 'DE2', 'OLB1', 'ILB1', 'ILB2', 'OLB2', 'CB1', 'FS', 'SS', 'CB2'],
  '4-4': ['DE1', 'DT1', 'DT2', 'DE2', 'OLB1', 'ILB1', 'ILB2', 'OLB2', 'CB1', 'FS', 'CB2'],
  '4-3': ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'OLB1', 'OLB2', 'CB1', 'FS', 'SS', 'CB2'],
  nickel: ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'OLB', 'CB1', 'CB2', 'NICKEL', 'FS', 'SS'],
  dime: ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'CB1', 'CB2', 'CB3', 'CB4', 'FS', 'SS'],
  'tampa-2': ['DE1', 'DT1', 'DT2', 'DE2', 'MLB', 'OLB1', 'OLB2', 'CB1', 'FS', 'SS', 'CB2'],
}

export function getFormationSlots(formation: DefensiveFormation) {
  return FORMATION_SLOTS[formation].map((id) => ({ id, ...SLOT_DEFINITIONS[id] }))
}

const DISPLAY_SLOT_ORDER = ['DE', 'DT', 'NT', 'OLB', 'ILB', 'CB', 'FS', 'SS']

export function getFormationSlotLabel(slotId: string) {
  const label = slotId.replace(/\d+$/, '')
  if (label === 'MLB') return 'ILB'
  if (label === 'NICKEL') return 'CB'
  return label
}

export function sortFormationSlotsForDisplay<T extends { id: string }>(slots: readonly T[]) {
  return [...slots].sort((left, right) => DISPLAY_SLOT_ORDER.indexOf(getFormationSlotLabel(left.id)) - DISPLAY_SLOT_ORDER.indexOf(getFormationSlotLabel(right.id)))
}

export function getStarterSlots(formation: DefensiveFormation): string[] {
  return getFormationSlots(formation).map(({ id }) => id)
}

export const DEFAULT_FORMATION: DefensiveFormation = '4-3'
export const STARTER_SLOTS = getStarterSlots(DEFAULT_FORMATION)
export const ROSTER_LIMIT = 17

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
  if (!isFormationSlot(slot)) return false
  const definition = SLOT_DEFINITIONS[slot]
  return definition.positions.includes(player.position.trim().toUpperCase())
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
