import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLeagueAchievements } from './achievements.ts'

const player = {
  id: 'defender-1',
  name: 'Test Defender',
  position: 'DE',
  weeklyStats: [
    { week: 3, stats: { games: 1, tackles: 4, soloTackles: 4, sacks: 2 } },
    { week: 4, stats: { games: 1, tackles: 8, soloTackles: 8, sacks: 4 } },
  ],
}

const matchups = [
  { week: 1, homeMemberId: 'team-a', awayMemberId: 'team-b', homePoints: 35, awayPoints: 20, isFinal: true },
  { week: 2, homeMemberId: 'team-a', awayMemberId: 'team-b', homePoints: 30, awayPoints: 22, isFinal: true },
  { week: 3, homeMemberId: 'team-a', awayMemberId: 'team-b', homePoints: 50, awayPoints: 18, isFinal: true },
  { week: 4, homeMemberId: 'team-a', awayMemberId: 'team-b', homePoints: 0, awayPoints: 0, isFinal: false },
]

test('builds league-wide finalized-week achievements with a player statline', () => {
  const achievements = buildLeagueAchievements({
    matchups,
    rosters: [
      { week: 3, memberId: 'team-a', playerId: 'defender-1', slot: 'DE1' },
      { week: 4, memberId: 'team-a', playerId: 'defender-1', slot: 'DE1' },
    ],
    members: [
      { id: 'team-a', teamName: 'Team A' },
      { id: 'team-b', teamName: 'Team B' },
    ],
    players: [player],
  })

  const streak = achievements.find((item) => item.id === 'streak-3-team-a')
  const threeWeekLeader = achievements.find((item) => item.id === 'three-week-3-team-a')
  const weeklyHigh = achievements.find((item) => item.id === 'weekly-high-3-team-a')
  const playerHigh = achievements.find((item) => item.id === 'player-high-3-team-a-defender-1')

  assert.equal(streak?.detail, '3 straight wins')
  assert.equal(threeWeekLeader?.detail, '115.0 points across weeks 1-3')
  assert.equal(weeklyHigh?.detail, '50.0 fantasy points')
  assert.equal(playerHigh?.playerName, 'Test Defender')
  assert.equal(playerHigh?.playerPoints, 13)
  assert.deepEqual(playerHigh?.statLine, [{ label: 'TKL', value: 4 }, { label: 'SACK', value: 2 }])
  assert.equal(achievements.some((item) => item.week === 4), false)
})
