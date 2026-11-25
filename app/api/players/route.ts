import { NextResponse } from 'next/server'
import {
  buildNflMatchups,
  getDefensivePositionGroup,
  sumDefensiveStats,
  type NflScheduleGame,
  type WeeklyDefensivePerformance,
} from '@/lib/league/matchups'
import { buildUniquePlayerNameIndex, normalizePlayerName } from '@/lib/league/player-identifiers'
import type { DefensiveStats, NflPlayer, WeeklyPlayerStats } from '@/lib/league/types'

export const revalidate = 21600

type SleeperPlayer = {
  player_id: string
  full_name?: string
  first_name?: string
  last_name?: string
  team?: string | null
  position?: string
  active?: boolean
  gsis_id?: string | null
  number?: number | null
  injury_status?: string | null
  headshot?: string | null
  height?: string | null
  weight?: number | null
  age?: number | null
  college?: string | null
}

type PlayerSeasonStats = {
  stats: DefensiveStats
  weeklyStats: Map<number, WeeklyPlayerStats>
}

type PlayerFeedData = {
  byPlayerId: Map<string, PlayerSeasonStats>
  playerIdByName: Map<string, string>
  performances: WeeklyDefensivePerformance[]
  statsThroughWeek: number | null
}

const emptyStats = (): DefensiveStats => ({
  games: 0, soloTackles: 0, assistedTackles: 0, tackles: 0, sacks: 0, sackYards: 0,
  tacklesForLoss: 0, tacklesForLossYards: 0, quarterbackHits: 0, quarterbackHurries: 0,
  quarterbackKnockdowns: 0, battedPasses: 0, interceptions: 0, interceptionYards: 0,
  interceptionReturnTouchdowns: 0, interceptionReturns: 0, passesDefended: 0, defensiveTargets: 0,
  defensiveCompletionsAllowed: 0, forcedFumbles: 0, fumblesRecovered: 0, fumbleRecoveryYards: 0,
  safeties: 0, defensiveTouchdowns: 0, missedTackles: 0, specialTeamsTackles: 0,
  specialTeamsAssistedTackles: 0, blockedKicksPunts: 0, specialTeamsForcedFumbles: 0,
  specialTeamsFumbleRecoveries: 0, blitzes: 0,
})

function parseCsvLine(line: string) {
  const values: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"' && line[index + 1] === '"' && quoted) { value += '"'; index += 1 }
    else if (character === '"') quoted = !quoted
    else if (character === ',' && !quoted) { values.push(value); value = '' }
    else value += character
  }
  values.push(value)
  return values
}

function numeric(value: string | undefined) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function metric(row: string[], indexes: number[]) {
  return indexes.reduce((total, index) => total + (index >= 0 ? numeric(row[index]) : 0), 0)
}

async function loadStats(season: number): Promise<PlayerFeedData> {
  const statsUrl = `https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${season}.csv`
  const response = await fetch(statsUrl, { next: { revalidate: 21600 } })
  if (!response.ok) throw new Error(`nflverse weekly stats feed returned ${response.status}`)

  const [headerLine, ...lines] = (await response.text()).split(/\r?\n/)
  if (!headerLine) throw new Error('nflverse weekly stats feed is empty.')
  const headers = parseCsvLine(headerLine)
  const indexes = (names: string[]) => names.map((name) => headers.indexOf(name)).filter((index) => index >= 0)
  const firstIndex = (names: string[]) => {
    const index = names.map((name) => headers.indexOf(name)).find((candidate) => candidate >= 0)
    return index === undefined ? [] : [index]
  }
  const column = (name: string) => headers.indexOf(name)
  const idIndex = column('player_id')
  const teamIndex = column('team')
  const opponentIndex = column('opponent_team')
  const gameIdIndex = column('game_id')
  const weekIndex = column('week')
  const positionIndex = column('position')
  const playerNameIndex = column('player_display_name')
  const seasonTypeIndex = column('season_type')
  const seasonIndex = column('season')
  const fields = {
    soloTackles: indexes(['def_tackles_solo']),
    assistedTackles: firstIndex(['def_tackle_assists', 'def_tackles_with_assist']),
    sacks: indexes(['def_sacks']),
    sackYards: indexes(['def_sack_yards']),
    tacklesForLoss: indexes(['def_tackles_for_loss']),
    tacklesForLossYards: indexes(['def_tackles_for_loss_yards']),
    quarterbackHits: indexes(['def_qb_hits']),
    quarterbackHurries: firstIndex(['def_qb_hurries', 'def_qb_hurry']),
    quarterbackKnockdowns: indexes(['def_qb_knockdowns']),
    battedPasses: firstIndex(['def_batted_passes', 'def_pass_batted']),
    interceptions: indexes(['def_interceptions']),
    interceptionYards: indexes(['def_interception_yards']),
    interceptionReturnTouchdowns: firstIndex(['def_interception_return_tds', 'def_int_tds', 'def_int_return_tds']),
    interceptionReturns: firstIndex(['def_interception_returns', 'def_interceptions']),
    passesDefended: indexes(['def_pass_defended']),
    defensiveTargets: indexes(['def_targets']),
    defensiveCompletionsAllowed: indexes(['def_completions_allowed']),
    forcedFumbles: firstIndex(['def_fumbles_forced', 'def_forced_fumbles']),
    fumblesRecovered: indexes(['fumble_recovery_own', 'fumble_recovery_opp']).length
      ? indexes(['fumble_recovery_own', 'fumble_recovery_opp'])
      : firstIndex(['def_fumbles_rec']),
    fumbleRecoveryYards: indexes(['fumble_recovery_yards_own', 'fumble_recovery_yards_opp']),
    safeties: indexes(['def_safeties']),
    defensiveTouchdowns: indexes(['def_tds']),
    missedTackles: indexes(['def_missed_tackles']),
    specialTeamsTackles: indexes(['st_tackles_solo']),
    specialTeamsAssistedTackles: firstIndex(['st_tackle_assists', 'st_tackles_with_assist']),
    blockedKicksPunts: indexes(['st_blocked_kicks', 'st_blocked_punts']).length
      ? indexes(['st_blocked_kicks', 'st_blocked_punts'])
      : indexes(['def_blocked_kicks', 'def_blocked_punts']),
    specialTeamsForcedFumbles: firstIndex(['st_fumbles_forced', 'st_forced_fumbles']),
    specialTeamsFumbleRecoveries: indexes(['st_fumbles_rec']),
    blitzes: indexes(['def_blitzes']),
  }
  const byPlayerId = new Map<string, PlayerSeasonStats>()
  const playerNamesById = new Map<string, string>()
  const performances: WeeklyDefensivePerformance[] = []
  let statsThroughWeek = 0

  for (const line of lines) {
    if (!line) continue
    const row = parseCsvLine(line)
    const id = row[idIndex]
    const week = Number(row[weekIndex])
    if (!id || !Number.isInteger(week) || row[seasonIndex] !== String(season) || row[seasonTypeIndex] !== 'REG') continue
    const stats = emptyStats()
    stats.games = 1
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) stats[key] = metric(row, fields[key])
    stats.tackles = stats.soloTackles + stats.assistedTackles
    statsThroughWeek = Math.max(statsThroughWeek, week)

    const current = byPlayerId.get(id) ?? { stats: emptyStats(), weeklyStats: new Map<number, WeeklyPlayerStats>() }
    if (!playerNamesById.has(id) && row[playerNameIndex]) playerNamesById.set(id, row[playerNameIndex])
    current.stats = sumDefensiveStats(current.stats, stats)
    const existingWeek = current.weeklyStats.get(week)
    current.weeklyStats.set(week, {
      week,
      opponent: row[opponentIndex] || null,
      stats: existingWeek ? sumDefensiveStats(existingWeek.stats, stats) : stats,
    })
    byPlayerId.set(id, current)

    const group = getDefensivePositionGroup(row[positionIndex])
    if (group && row[teamIndex] && row[gameIdIndex]) {
      performances.push({ gameId: row[gameIdIndex], team: row[teamIndex], group, stats })
    }
  }

  const playerIdByName = buildUniquePlayerNameIndex(
    [...playerNamesById].map(([id, name]) => ({ id, name })),
  )

  return { byPlayerId, playerIdByName, performances, statsThroughWeek: statsThroughWeek || null }
}

async function loadSchedule(season: number): Promise<NflScheduleGame[]> {
  const scheduleUrl = 'https://github.com/nflverse/nfldata/raw/master/data/games.csv'
  const response = await fetch(scheduleUrl, { next: { revalidate: 21600 } })
  if (!response.ok) throw new Error(`nflverse schedule feed returned ${response.status}`)
  const [headerLine, ...lines] = (await response.text()).split(/\r?\n/)
  if (!headerLine) throw new Error('nflverse schedule feed is empty.')
  const headers = parseCsvLine(headerLine)
  const column = (name: string) => headers.indexOf(name)
  const seasonIndex = column('season')
  const gameTypeIndex = column('game_type')
  const gameIdIndex = column('game_id')
  const weekIndex = column('week')
  const homeIndex = column('home_team')
  const awayIndex = column('away_team')
  const homeScoreIndex = column('home_score')
  const awayScoreIndex = column('away_score')
  const score = (value: string | undefined) => {
    if (value === undefined || value.trim() === '') return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  return lines.flatMap((line): NflScheduleGame[] => {
    if (!line) return []
    const row = parseCsvLine(line)
    if (row[seasonIndex] !== String(season) || row[gameTypeIndex] !== 'REG') return []
    const week = Number(row[weekIndex])
    const gameId = row[gameIdIndex]
    const homeTeam = row[homeIndex]
    const awayTeam = row[awayIndex]
    if (!gameId || !Number.isInteger(week) || !homeTeam || !awayTeam) return []
    return [{
      gameId, season, seasonType: 'REG', week, homeTeam, awayTeam,
      homeScore: score(row[homeScoreIndex]), awayScore: score(row[awayScoreIndex]),
    }]
  })
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown data source error'
}

export async function GET() {
  const season = 2026
  try {
    const playersResponse = await fetch('https://api.sleeper.app/v1/players/nfl', { next: { revalidate: 86400 } })
    if (!playersResponse.ok) throw new Error(`NFL player feed returned ${playersResponse.status}`)
    const [statsResult, scheduleResult] = await Promise.allSettled([loadStats(season), loadSchedule(season)])
    const stats = statsResult.status === 'fulfilled' ? statsResult.value : null
    const schedule = scheduleResult.status === 'fulfilled' ? scheduleResult.value : null
    const statsError = statsResult.status === 'rejected' ? errorMessage(statsResult.reason) : null
    const scheduleError = scheduleResult.status === 'rejected' ? errorMessage(scheduleResult.reason) : null
    if (statsError) console.error('Failed to load weekly NFL stats:', statsError)
    if (scheduleError) console.error('Failed to load NFL schedule:', scheduleError)

    const roster = Object.values((await playersResponse.json()) as Record<string, SleeperPlayer>)
    const sleeperPlayerIdByName = buildUniquePlayerNameIndex(roster.flatMap((player) => {
      const name = player.full_name || [player.first_name, player.last_name].filter(Boolean).join(' ')
      return name ? [{ id: player.player_id, name }] : []
    }))
    const players = roster.flatMap((player): NflPlayer[] => {
      const group = getDefensivePositionGroup(player.position)
      const name = player.full_name || [player.first_name, player.last_name].filter(Boolean).join(' ')
      if (!player.active || !player.team || !group || !name) return []
      const normalizedName = normalizePlayerName(name)
      const gsisId = player.gsis_id?.trim() ?? ''
      const statsPlayerId = stats?.byPlayerId.has(gsisId)
        ? gsisId
        : sleeperPlayerIdByName.get(normalizedName) === player.player_id
          ? stats?.playerIdByName.get(normalizedName)
          : undefined
      const playerStats = statsPlayerId ? stats?.byPlayerId.get(statsPlayerId) : undefined
      const headshot = player.headshot || `https://sleepercdn.com/content/nfl/players/${player.player_id}.jpg`
      return [{
        id: player.player_id,
        name,
        team: player.team,
        position: player.position ?? group,
        group,
        number: player.number ?? null,
        injuryStatus: player.injury_status || 'Healthy',
        headshot,
        height: player.height ?? null,
        weight: player.weight ?? null,
        age: player.age ?? null,
        college: player.college ?? null,
        stats: playerStats?.stats ?? emptyStats(),
        weeklyStats: playerStats ? [...playerStats.weeklyStats.values()].sort((a, b) => b.week - a.week) : [],
      }]
    }).sort((a, b) => a.name.localeCompare(b.name))

    const matchups = schedule ? buildNflMatchups(schedule, stats?.performances ?? [], season) : null
    const matchupError = scheduleError
      ?? (schedule?.length ? null : 'No regular-season NFL schedule is available.')
      ?? (matchups?.week === null ? 'No upcoming NFL week is available.' : null)
    const responseMatchups = matchups ?? { week: null, teams: {} }
    const statsThroughWeek = stats?.statsThroughWeek ?? null
    const statsThrough = statsThroughWeek ? `Through NFL week ${statsThroughWeek}` : 'No regular-season stats released yet'

    return NextResponse.json({
      season,
      statsThrough,
      statsThroughWeek,
      statsError,
      matchupError,
      matchups: responseMatchups,
      players,
    }, {
      headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' },
    })
  } catch (error) {
    return NextResponse.json({ error: 'NFL player data is temporarily unavailable.', detail: errorMessage(error) }, { status: 502 })
  }
}
