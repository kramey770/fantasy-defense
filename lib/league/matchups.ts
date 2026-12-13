import type {
  DefensivePositionGroup,
  DefensiveStats,
  NflMatchupData,
} from './types'
import { calculateLeagueIdpPoints } from './scoring.ts'

export type NflScheduleGame = {
  gameId: string
  season: number
  seasonType: string
  week: number
  homeTeam: string
  awayTeam: string
  homeScore: number | null
  awayScore: number | null
}

export type WeeklyDefensivePerformance = {
  gameId: string
  team: string
  group: DefensivePositionGroup
  stats: DefensiveStats
}

const POSITION_GROUPS: DefensivePositionGroup[] = ['DL', 'LB', 'DB']
const STAT_KEYS: (keyof DefensiveStats)[] = [
  'soloTackles', 'assistedTackles', 'sacks', 'sackYards', 'tacklesForLoss', 'tacklesForLossYards', 'defensiveSnaps',
  'quarterbackHits', 'quarterbackHurries', 'quarterbackKnockdowns', 'battedPasses', 'interceptions',
  'interceptionYards', 'interceptionReturnTouchdowns', 'interceptionReturns', 'passesDefended',
  'defensiveTargets', 'defensiveCompletionsAllowed', 'forcedFumbles', 'fumblesRecovered',
  'fumbleRecoveryYards', 'safeties', 'defensiveTouchdowns', 'missedTackles', 'specialTeamsTackles',
  'specialTeamsAssistedTackles', 'blockedKicksPunts', 'specialTeamsForcedFumbles',
  'specialTeamsFumbleRecoveries', 'blitzes',
]

export function getDefensivePositionGroup(position?: string): DefensivePositionGroup | null {
  if (['DE', 'DT', 'NT', 'DL', 'EDGE'].includes(position ?? '')) return 'DL'
  if (['LB', 'ILB', 'OLB', 'MLB'].includes(position ?? '')) return 'LB'
  if (['CB', 'DB', 'S', 'FS', 'SS', 'SAF'].includes(position ?? '')) return 'DB'
  return null
}

export function calculateIdpPoints(stats: DefensiveStats) {
  return calculateLeagueIdpPoints(stats, {})
}

function isComplete(game: NflScheduleGame) {
  return game.homeScore !== null && Number.isFinite(game.homeScore) &&
    game.awayScore !== null && Number.isFinite(game.awayScore)
}

function seasonGames(games: NflScheduleGame[], season: number) {
  return games.filter((game) => game.season === season && game.seasonType === 'REG' && game.homeTeam && game.awayTeam)
}

export function findNextNflWeek(games: NflScheduleGame[], season: number): number | null {
  const regularSeason = seasonGames(games, season)
  const weeks = new Map<number, NflScheduleGame[]>()
  for (const game of regularSeason) {
    const weekGames = weeks.get(game.week) ?? []
    weekGames.push(game)
    weeks.set(game.week, weekGames)
  }

  const completedWeeks = [...weeks.entries()]
    .filter(([, weekGames]) => weekGames.every(isComplete))
    .map(([week]) => week)
  const lastCompleted = completedWeeks.length ? Math.max(...completedWeeks) : 0
  const upcoming = [...weeks.entries()]
    .filter(([week, weekGames]) => week > lastCompleted && weekGames.every((game) => !isComplete(game)))
    .map(([week]) => week)
    .sort((a, b) => a - b)

  if (upcoming.length) return upcoming[0]
  const remaining = [...weeks.keys()].filter((week) => week > lastCompleted).sort((a, b) => a - b)
  return remaining[0] ?? null
}

export function buildNflMatchups(
  games: NflScheduleGame[],
  performances: WeeklyDefensivePerformance[],
  season: number,
): NflMatchupData {
  const regularSeason = seasonGames(games, season)
  const completedGames = regularSeason.filter(isComplete)
  const nextWeek = findNextNflWeek(regularSeason, season)
  const teams = new Set(regularSeason.flatMap((game) => [game.homeTeam, game.awayTeam]))
  const gamesById = new Map(completedGames.map((game) => [game.gameId, game]))
  const pointsByTeam = new Map<string, Map<DefensivePositionGroup, number>>()
  const playedGames = new Map<string, Set<string>>()

  for (const team of teams) {
    const positionPoints = new Map<DefensivePositionGroup, number>()
    const positionGames = new Set<string>()
    pointsByTeam.set(team, positionPoints)
    playedGames.set(team, positionGames)
  }

  for (const game of completedGames) {
    for (const team of [game.homeTeam, game.awayTeam]) {
      for (const group of POSITION_GROUPS) playedGames.get(team)?.add(`${group}:${game.gameId}`)
    }
  }

  for (const performance of performances) {
    const game = gamesById.get(performance.gameId)
    if (!game) continue
    const opponent = performance.team === game.homeTeam
      ? game.awayTeam
      : performance.team === game.awayTeam
        ? game.homeTeam
        : null
    if (!opponent) continue
    const positionPoints = pointsByTeam.get(opponent)
    if (!positionPoints) continue
    positionPoints.set(
      performance.group,
      (positionPoints.get(performance.group) ?? 0) + calculateIdpPoints(performance.stats),
    )
  }

  const rankByGroup = new Map<DefensivePositionGroup, Map<string, { pointsAllowedPerGame: number; rank: number; rankedTeams: number; games: number }>>()
  for (const group of POSITION_GROUPS) {
    const averages = [...teams].flatMap((team) => {
      const gamesPlayed = [...(playedGames.get(team) ?? [])].filter((key) => key.startsWith(`${group}:`)).length
      if (!gamesPlayed) return []
      return [{ team, games: gamesPlayed, points: (pointsByTeam.get(team)?.get(group) ?? 0) / gamesPlayed }]
    })
    const ratings = new Map<string, { pointsAllowedPerGame: number; rank: number; rankedTeams: number; games: number }>()
    for (const average of averages) {
      ratings.set(average.team, {
        pointsAllowedPerGame: average.points,
        rank: 1 + averages.filter((other) => other.points < average.points).length,
        rankedTeams: averages.length,
        games: average.games,
      })
    }
    rankByGroup.set(group, ratings)
  }

  if (nextWeek === null) return { week: null, teams: {} }

  const nextWeekGames = regularSeason.filter((game) => game.week === nextWeek)
  const teamMatchups: NflMatchupData['teams'] = {}
  for (const team of teams) {
    const game = nextWeekGames.find((candidate) => candidate.homeTeam === team || candidate.awayTeam === team)
    teamMatchups[team] = {
      week: nextWeek,
      opponent: game ? game.homeTeam === team ? game.awayTeam : game.homeTeam : null,
      home: game ? game.homeTeam === team : null,
      isBye: nextWeekGames.length > 0 && !game,
      pointsAllowed: Object.fromEntries(POSITION_GROUPS.map((group) => [
        group,
        rankByGroup.get(group)?.get(game ? (game.homeTeam === team ? game.awayTeam : game.homeTeam) : '') ?? {
          pointsAllowedPerGame: null,
          rank: null,
          rankedTeams: 0,
          games: 0,
        },
      ])),
    }
  }

  return { week: nextWeek, teams: teamMatchups }
}

export function sumDefensiveStats(left: DefensiveStats, right: DefensiveStats): DefensiveStats {
  const result = { ...left }
  for (const key of STAT_KEYS) result[key] = (left[key] ?? 0) + (right[key] ?? 0)
  result.games = left.games + right.games
  result.tackles = result.soloTackles + result.assistedTackles
  return result
}
