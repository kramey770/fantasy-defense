import assert from 'node:assert/strict'
import test from 'node:test'
import { applyLeagueAction, compatibleSlot, createInitialLeague, getFormationSlots, getStarterSlots, ROSTER_LIMIT } from './state.ts'

function player(id, position) {
  const group = ['DE', 'DT', 'NT', 'DL', 'EDGE'].includes(position) ? 'DL' :
    ['LB', 'ILB', 'OLB', 'MLB'].includes(position) ? 'LB' : 'DB'
  return {
    id,
    name: id,
    team: 'BUF',
    position,
    group,
    number: null,
    injuryStatus: 'Healthy',
    headshot: null,
    height: null,
    weight: null,
    age: null,
    college: null,
    stats: {},
  }
}

test('all supported formations expose eleven starters with traditional personnel counts', () => {
  for (const [formation, counts] of [
    ['3-4', [3, 4, 4]],
    ['4-4', [4, 4, 3]],
    ['4-3', [4, 3, 4]],
    ['tampa-2', [4, 3, 4]],
    ['nickel', [4, 2, 5]],
    ['dime', [4, 1, 6]],
  ]) {
    const slots = getFormationSlots(formation)
    assert.equal(slots.length, 11)
    assert.deepEqual(['DL', 'LB', 'DB'].map((group) => slots.filter((slot) => slot.group === group).length), counts)
  }
  assert.deepEqual(getStarterSlots('dime').filter((slot) => slot.startsWith('CB')), ['CB1', 'CB2', 'CB3', 'CB4'])
  assert.deepEqual(getStarterSlots('dime').filter((slot) => ['FS', 'SS'].includes(slot)), ['FS', 'SS'])
})

test('starter eligibility checks defensive positions rather than broad groups', () => {
  assert.equal(compatibleSlot(player('edge', 'EDGE'), 'DE1'), true)
  assert.equal(compatibleSlot(player('edge', 'EDGE'), 'DT1'), false)
  assert.equal(compatibleSlot(player('tackle', 'DT'), 'NT'), true)
  assert.equal(compatibleSlot(player('tackle', 'DT'), 'DE1'), false)
  assert.equal(compatibleSlot(player('corner', 'CB'), 'CB3'), true)
  assert.equal(compatibleSlot(player('corner', 'CB'), 'FS'), false)
  assert.equal(compatibleSlot(player('safety', 'S'), 'SS'), true)
  assert.equal(compatibleSlot(player('safety', 'S'), 'CB1'), false)
})

test('changing formation reassigns eligible starters and benches invalid slots', () => {
  const state = createInitialLeague()
  state.teams[0].roster = [
    { player: player('dl', 'DE'), slot: 'DE1' },
    { player: player('lb', 'ILB'), slot: 'ILB1' },
    { player: player('db', 'CB'), slot: 'CB1' },
    { player: player('safety', 'S'), slot: 'SS' },
  ]

  const updated = applyLeagueAction(state, { type: 'set-formation', formation: '3-4' })
  const roster = updated.teams[0].roster
  assert.equal(roster.find((entry) => entry.player.id === 'dl').slot, 'DE1')
  assert.equal(roster.find((entry) => entry.player.id === 'lb').slot, 'ILB1')
  assert.equal(roster.find((entry) => entry.player.id === 'db').slot, 'CB1')
  assert.equal(roster.find((entry) => entry.player.id === 'safety').slot, 'SS')
})

test('draft accepts seventeen players per team and completes after thirty-four picks', () => {
  const state = createInitialLeague()
  state.draftStatus = 'active'
  assert.equal(ROSTER_LIMIT, 17)
  const completed = Array.from({ length: ROSTER_LIMIT * 2 }, (_, index) => player(`player-${index}`, 'DL'))
    .reduce((current, next) => applyLeagueAction(current, { type: 'pick', player: next }), state)
  assert.equal(completed.picks.length, 34)
  assert.equal(completed.teams[0].roster.length, 17)
  assert.equal(completed.teams[1].roster.length, 17)
  assert.equal(completed.draftStatus, 'complete')
})

test('weekly advancement retains the completed week before clearing current rosters', () => {
  const state = createInitialLeague()
  state.draftStatus = 'complete'
  state.teams[0].roster = [{ player: player('dl', 'DL'), slot: 'DL1' }]
  state.picks = [{ number: 1, teamId: 'you', player: state.teams[0].roster[0].player, round: 1 }]

  const next = applyLeagueAction(state, { type: 'next-week' })
  assert.equal(next.week, state.week + 1)
  assert.equal(next.teams[0].roster.length, 0)
  assert.equal(next.history.length, 1)
  assert.equal(next.history[0].week, state.week)
  assert.equal(next.history[0].picks[0].player.id, 'dl')
  assert.equal(next.history[0].teams[0].roster[0].player.id, 'dl')
})
