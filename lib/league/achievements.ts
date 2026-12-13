import { calculateLeagueIdpPoints, DEFAULT_LEAGUE_SCORING } from './scoring.ts'
import type { DefensiveStats, NflPlayer } from './types'

export type FinalizedLeagueMatchup = {
  week: number
  homeMemberId: string
  awayMemberId: string
  homePoints: number
  awayPoints: number
  isFinal: boolean
}

export type LeagueRosterHistoryEntry = {
  week: number
  memberId: string
  playerId: string
  slot: string | null
}

export type AchievementMember = {
  id: string
  teamName: string
}

export type LeagueAchievement = {
  id: string
  week: number
  kind: 'streak' | 'three-week' | 'weekly-high' | 'player-high'
  title: string
  teamName: string
  detail: string
  playerName?: string
  playerPosition?: string
  playerPoints?: number
  statLine?: { label: string; value: number }[]
}

const PLAYER_STATLINE: { key: keyof DefensiveStats; label: string }[] = [
  { key: 'tackles', label: 'TKL' },
  { key: 'sacks', label: 'SACK' },
  { key: 'tacklesForLoss', label: 'TFL' },
  { key: 'interceptions', label: 'INT' },
  { key: 'passesDefended', label: 'PD' },
  { key: 'quarterbackHits', label: 'QB HIT' },
  { key: 'forcedFumbles', label: 'FF' },
  { key: 'fumblesRecovered', label: 'FR' },
]

export function buildLeagueAchievements({
  matchups,
  rosters,
  members,
  players,
  scoring = DEFAULT_LEAGUE_SCORING,
}: {
  matchups: FinalizedLeagueMatchup[]
  rosters: LeagueRosterHistoryEntry[]
  members: AchievementMember[]
  players: NflPlayer[]
  scoring?: Record<string, number>
}): LeagueAchievement[] {
  const finalMatchups = matchups.filter((matchup) => matchup.isFinal).sort((left, right) => left.week - right.week)
  const weeks = [...new Set(finalMatchups.map(({ week }) => week))]
  const memberById = new Map(members.map((member) => [member.id, member]))
  const playerById = new Map(players.map((player) => [player.id, player]))
  const scoresByWeek = new Map<number, Map<string, number>>()
  const resultsByMember = new Map<string, { week: number; result: 'win' | 'loss' | 'tie' }[]>()

  for (const matchup of finalMatchups) {
    const scores = scoresByWeek.get(matchup.week) ?? new Map<string, number>()
    scores.set(matchup.homeMemberId, matchup.homePoints)
    scores.set(matchup.awayMemberId, matchup.awayPoints)
    scoresByWeek.set(matchup.week, scores)
    const homeResult = matchup.homePoints === matchup.awayPoints ? 'tie' : matchup.homePoints > matchup.awayPoints ? 'win' : 'loss'
    const awayResult = matchup.homePoints === matchup.awayPoints ? 'tie' : matchup.awayPoints > matchup.homePoints ? 'win' : 'loss'
    resultsByMember.set(matchup.homeMemberId, [...(resultsByMember.get(matchup.homeMemberId) ?? []), { week: matchup.week, result: homeResult }])
    resultsByMember.set(matchup.awayMemberId, [...(resultsByMember.get(matchup.awayMemberId) ?? []), { week: matchup.week, result: awayResult }])
  }

  const achievements: LeagueAchievement[] = []
  for (const week of weeks.slice().reverse()) {
    const weeklyScores = scoresByWeek.get(week) ?? new Map<string, number>()
    const weeklyLeader = [...weeklyScores.entries()]
      .map(([memberId, score]) => ({ member: memberById.get(memberId), score }))
      .filter((entry): entry is { member: AchievementMember; score: number } => Boolean(entry.member))
      .sort((left, right) => right.score - left.score || left.member.teamName.localeCompare(right.member.teamName))[0]

    if (weeklyLeader && weeklyLeader.score > 0) {
      achievements.push({
        id: `weekly-high-${week}-${weeklyLeader.member.id}`,
        week,
        kind: 'weekly-high',
        title: 'Weekly high score',
        teamName: weeklyLeader.member.teamName,
        detail: `${weeklyLeader.score.toFixed(1)} fantasy points`,
      })
    }

    const playerLeader = rosters.filter((entry) => entry.week === week).flatMap((entry) => {
      const player = playerById.get(entry.playerId)
      const line = player?.weeklyStats?.find((item) => item.week === week)
      if (!player || !line?.stats.games) return []
      return [{ member: memberById.get(entry.memberId), player, stats: line.stats, points: calculateLeagueIdpPoints(line.stats, scoring) }]
    }).filter((entry) => Boolean(entry.member))
      .sort((left, right) => right.points - left.points || left.player.name.localeCompare(right.player.name))[0]

    if (playerLeader?.member) {
      const statLine = PLAYER_STATLINE.flatMap(({ key, label }) => playerLeader.stats[key] > 0
        ? [{ label, value: playerLeader.stats[key] }]
        : []).slice(0, 5)
      achievements.push({
        id: `player-high-${week}-${playerLeader.member.id}-${playerLeader.player.id}`,
        week,
        kind: 'player-high',
        title: 'Best player performance',
        teamName: playerLeader.member.teamName,
        detail: `${playerLeader.points.toFixed(1)} IDP points`,
        playerName: playerLeader.player.name,
        playerPosition: playerLeader.player.position,
        playerPoints: playerLeader.points,
        statLine,
      })
    }

    const weekIndex = weeks.indexOf(week)
    const threeWeeks = weeks.slice(Math.max(0, weekIndex - 2), weekIndex + 1)
    if (threeWeeks.length === 3 && threeWeeks[0] === week - 2 && threeWeeks[1] === week - 1) {
      const totalScores = new Map<string, number>()
      for (const completedWeek of threeWeeks) {
        for (const [memberId, score] of scoresByWeek.get(completedWeek) ?? []) {
          totalScores.set(memberId, (totalScores.get(memberId) ?? 0) + score)
        }
      }
      const leader = [...totalScores.entries()]
        .map(([memberId, score]) => ({ member: memberById.get(memberId), score }))
        .filter((entry): entry is { member: AchievementMember; score: number } => Boolean(entry.member))
        .sort((left, right) => right.score - left.score || left.member.teamName.localeCompare(right.member.teamName))[0]
      if (leader && leader.score > 0) {
        achievements.push({
          id: `three-week-${week}-${leader.member.id}`,
          week,
          kind: 'three-week',
          title: 'Three-week scoring leader',
          teamName: leader.member.teamName,
          detail: `${leader.score.toFixed(1)} points across weeks ${threeWeeks[0]}-${week}`,
        })
      }
    }

    for (const member of members) {
      const results = (resultsByMember.get(member.id) ?? []).filter((result) => result.week <= week).sort((left, right) => right.week - left.week)
      let streak = 0
      for (const result of results) {
        if (result.result !== 'win') break
        streak += 1
      }
      if (streak >= 2 && results[0]?.week === week) {
        achievements.push({
          id: `streak-${week}-${member.id}`,
          week,
          kind: 'streak',
          title: 'Win streak',
          teamName: member.teamName,
          detail: `${streak} straight wins`,
        })
      }
    }
  }

  return achievements
}
