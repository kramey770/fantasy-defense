import { getDefensivePositionGroup } from './league/matchups.ts'
import type { DefensivePositionGroup, DefensiveStats, NflPlayer, PlayerGameStatLine, WeeklyPlayerStats } from './league/types.ts'

export type SportsDataIORecord = Record<string, unknown>

export type SportsDataIOHeadshot = {
  preferred: string | null
  withBackground: string | null
  noBackground: string | null
}

export function sportsDataText(record: SportsDataIORecord, ...keys: string[]) {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return null
}

export function sportsDataImageUrl(record: SportsDataIORecord, ...keys: string[]) {
  const value = sportsDataText(record, ...keys)
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    if (!value.startsWith('//')) return null
    return new URL(value, 'https://sportsdata.io').href
  }
}

export function mapSportsDataIOHeadshots(records: SportsDataIORecord[]) {
  const headshots = new Map<string, SportsDataIOHeadshot>()
  for (const record of records) {
    const playerId = sportsDataText(record, 'PlayerID')
    if (!playerId) continue
    headshots.set(playerId, {
      preferred: sportsDataImageUrl(record, 'PreferredHostedHeadshotUrl'),
      withBackground: sportsDataImageUrl(record, 'HostedHeadshotWithBackgroundUrl'),
      noBackground: sportsDataImageUrl(record, 'HostedHeadshotNoBackgroundUrl'),
    })
  }
  return headshots
}

export function sportsDataNumber(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (typeof value === 'string' && !value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function getStatsWeekLimit(records: SportsDataIORecord[], scheduleMaxWeek: number) {
  const latestCompletedWeek = records.flatMap((record) => {
    const week = sportsDataNumber(record.Week)
    const status = sportsDataText(record, 'Status')?.toLowerCase()
    const completedByStatus = status === 'final' || status === 'completed' || status === 'complete' || status?.startsWith('f/')
    const homeScore = sportsDataNumber(record.HomeScore)
    const awayScore = sportsDataNumber(record.AwayScore)
    const completedByScore = homeScore !== null && awayScore !== null
    return week !== null && Number.isInteger(week) && (completedByStatus || completedByScore) ? [week] : []
  }).reduce((latest, week) => Math.max(latest, week), 0)
  return latestCompletedWeek || Math.min(scheduleMaxWeek, 1)
}

function stat(record: SportsDataIORecord, ...keys: string[]) {
  for (const key of keys) {
    const value = sportsDataNumber(record[key])
    if (value !== null) return value
  }
  return 0
}

function played(record: SportsDataIORecord) {
  const value = record.Played
  return value !== false && value !== 0 && value !== '0' && value !== 'false'
}

export function mapSportsDataIOPlayerGameStatLine(record: SportsDataIORecord, season: number): PlayerGameStatLine | null {
  const playerId = sportsDataText(record, 'PlayerID')
  const week = sportsDataNumber(record.Week)
  const gameId = sportsDataText(record, 'GameKey', 'GameID', 'PlayerGameID')
  if (!playerId || !gameId || week === null || !Number.isInteger(week)) return null
  return {
    playerId,
    season,
    week,
    gameId,
    gameDate: sportsDataText(record, 'GameDate', 'DateTime'),
    opponent: sportsDataText(record, 'Opponent'),
    played: played(record),
    providerUpdatedAt: sportsDataText(record, 'Updated'),
    stats: mapSportsDataIODefensiveStats(record),
  }
}

export function emptyDefensiveStats(): DefensiveStats {
  return {
    games: 0, soloTackles: 0, assistedTackles: 0, tackles: 0, sacks: 0, sackYards: 0,
    tacklesForLoss: 0, tacklesForLossYards: 0, defensiveSnaps: 0, quarterbackHits: 0, quarterbackHurries: 0,
    quarterbackKnockdowns: 0, battedPasses: 0, interceptions: 0, interceptionYards: 0,
    interceptionReturnTouchdowns: 0, interceptionReturns: 0, passesDefended: 0, defensiveTargets: 0,
    defensiveCompletionsAllowed: 0, forcedFumbles: 0, fumblesRecovered: 0, fumbleRecoveryYards: 0,
    safeties: 0, defensiveTouchdowns: 0, missedTackles: 0, specialTeamsTackles: 0,
    specialTeamsAssistedTackles: 0, blockedKicksPunts: 0, specialTeamsForcedFumbles: 0,
    specialTeamsFumbleRecoveries: 0, blitzes: 0,
  }
}

export function mapSportsDataIODefensiveStats(record: SportsDataIORecord): DefensiveStats {
  const soloTackles = stat(record, 'SoloTackles')
  const assistedTackles = stat(record, 'AssistedTackles')
  return {
    games: played(record) ? 1 : 0,
    soloTackles,
    assistedTackles,
    tackles: soloTackles + assistedTackles,
    sacks: stat(record, 'Sacks'),
    sackYards: stat(record, 'SackYards'),
    tacklesForLoss: stat(record, 'TacklesForLoss'),
    tacklesForLossYards: stat(record, 'TacklesForLossYards'),
    defensiveSnaps: stat(record, 'DefensiveSnapsPlayed'),
    quarterbackHits: stat(record, 'QuarterbackHits', 'QBHits'),
    quarterbackHurries: stat(record, 'QuarterbackHurries', 'QBHurries'),
    quarterbackKnockdowns: stat(record, 'QuarterbackKnockdowns', 'QBKnockdowns'),
    battedPasses: stat(record, 'BattedPasses'),
    interceptions: stat(record, 'Interceptions'),
    interceptionYards: stat(record, 'InterceptionReturnYards'),
    interceptionReturnTouchdowns: stat(record, 'InterceptionReturnTouchdowns'),
    interceptionReturns: stat(record, 'InterceptionReturns', 'Interceptions'),
    passesDefended: stat(record, 'PassesDefended'),
    defensiveTargets: stat(record, 'DefensiveTargets'),
    defensiveCompletionsAllowed: stat(record, 'DefensiveCompletionsAllowed'),
    forcedFumbles: stat(record, 'FumblesForced', 'ForcedFumbles'),
    fumblesRecovered: stat(record, 'FumblesRecovered'),
    fumbleRecoveryYards: stat(record, 'FumbleRecoveryYards'),
    safeties: stat(record, 'Safeties'),
    defensiveTouchdowns: stat(record, 'DefensiveTouchdowns'),
    missedTackles: stat(record, 'MissedTackles'),
    specialTeamsTackles: stat(record, 'SpecialTeamsSoloTackles'),
    specialTeamsAssistedTackles: stat(record, 'SpecialTeamsAssistedTackles'),
    blockedKicksPunts: stat(record, 'BlockedKicks') + stat(record, 'BlockedPunts'),
    specialTeamsForcedFumbles: stat(record, 'SpecialTeamsFumblesForced'),
    specialTeamsFumbleRecoveries: stat(record, 'SpecialTeamsFumblesRecovered'),
    blitzes: stat(record, 'Blitzes'),
  }
}

function playerAge(record: SportsDataIORecord) {
  const age = sportsDataNumber(record.Age)
  if (age !== null) return age
  const birthDate = sportsDataText(record, 'BirthDate')
  if (!birthDate) return null
  const birth = new Date(birthDate)
  if (!Number.isFinite(birth.getTime())) return null
  const today = new Date()
  return today.getFullYear() - birth.getFullYear() -
    (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate()) ? 1 : 0)
}

export function mapSportsDataIOPlayer(
  record: SportsDataIORecord,
  stats: DefensiveStats = emptyDefensiveStats(),
  weeklyStats: WeeklyPlayerStats[] = [],
  headshots?: SportsDataIOHeadshot | null,
): NflPlayer | null {
  const id = sportsDataText(record, 'PlayerID')
  const name = sportsDataText(record, 'Name')
    ?? [sportsDataText(record, 'FirstName'), sportsDataText(record, 'LastName')].filter(Boolean).join(' ')
  const team = sportsDataText(record, 'Team')
  const position = sportsDataText(record, 'Position')
  const group: DefensivePositionGroup | null = getDefensivePositionGroup(position ?? undefined)
  if (!id || !name || !team || !position || !group) return null

  const weight = sportsDataNumber(record.Weight)
  return {
    id,
    name,
    team,
    position,
    group,
    number: sportsDataNumber(record.Number),
    injuryStatus: sportsDataText(record, 'InjuryStatus') ?? 'Healthy',
    headshot: headshots?.preferred
      ?? headshots?.withBackground
      ?? headshots?.noBackground
      ?? sportsDataImageUrl(record, 'UsaTodayHeadshotUrl', 'UsaTodayHeadshotNoBackgroundUrl', 'PhotoUrl'),
    headshotWithBackground: headshots?.withBackground ?? sportsDataImageUrl(record, 'UsaTodayHeadshotUrl'),
    headshotNoBackground: headshots?.noBackground ?? sportsDataImageUrl(record, 'UsaTodayHeadshotNoBackgroundUrl'),
    height: sportsDataText(record, 'Height'),
    weight,
    age: playerAge(record),
    college: sportsDataText(record, 'College'),
    stats,
    weeklyStats,
  }
}

export async function fetchSportsDataIO(
  path: string,
  apiKey: string,
  revalidate: number,
): Promise<SportsDataIORecord[]> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15_000)
  let response: Response
  try {
    const oversizedResponse = path.startsWith('scores/json/PlayersByAvailable') || path.startsWith('stats/json/PlayerGameStatsByWeek')
    response = await fetch(`https://api.sportsdata.io/v3/nfl/${path}`, {
      headers: { 'Ocp-Apim-Subscription-Key': apiKey },
      ...(oversizedResponse ? { cache: 'no-store' as const } : { next: { revalidate } }),
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timeout)
  }
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(`SportsDataIO ${path} denied access for the current subscription`)
    }
    throw new Error(`SportsDataIO ${path} returned ${response.status}`)
  }

  const payload: unknown = await response.json()
  if (!Array.isArray(payload) || payload.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) {
    throw new Error(`SportsDataIO ${path} returned an unexpected response.`)
  }
  return payload as SportsDataIORecord[]
}
