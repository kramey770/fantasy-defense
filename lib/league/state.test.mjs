import assert from 'node:assert/strict'
import test from 'node:test'
import { applyLeagueAction, createInitialLeague, getStarterSlots } from './state.ts'

function player(id, group) {
  return {
    id,
    name: id,
    team: 'BUF',
    position: group,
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

test('base formations expose eleven group-specific starter slots', () => {
  for (const [formation, counts] of [['3-4', [3, 4, 4]], ['4-4', [4, 4, 3]], ['4-3', [4, 3, 4]]]) {
    const slots = getStarterSlots(formation)
    assert.equal(slots.length, 11)
    assert.deepEqual(['DL', 'LB', 'DB'].map((group) => slots.filter((slot) => slot.startsWith(group)).length), counts)
  }
})

test('changing formation reassigns eligible starters and benches invalid slots', () => {
  const state = createInitialLeague()
  state.teams[0].roster = [
    { player: player('dl', 'DL'), slot: 'DL1' },
    { player: player('lb', 'LB'), slot: 'LB1' },
    { player: player('db', 'DB'), slot: 'DB1' },
    { player: player('flex', 'DB'), slot: 'FLEX' },
  ]

  const updated = applyLeagueAction(state, { type: 'set-formation', formation: '3-4' })
  const roster = updated.teams[0].roster
  assert.equal(roster.find((entry) => entry.player.id === 'dl').slot, 'DL1')
  assert.equal(roster.find((entry) => entry.player.id === 'lb').slot, 'LB1')
  assert.equal(roster.find((entry) => entry.player.id === 'db').slot, 'DB1')
  assert.equal(roster.find((entry) => entry.player.id === 'flex').slot, 'DB2')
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
