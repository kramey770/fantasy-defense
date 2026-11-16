import { NextResponse } from 'next/server'
import type { DefensiveStats, NflPlayer } from '@/lib/league/types'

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

function groupPosition(position?: string): NflPlayer['group'] | null {
  if (['DE', 'DT', 'NT', 'DL', 'EDGE'].includes(position ?? '')) return 'DL'
  if (['LB', 'ILB', 'OLB', 'MLB'].includes(position ?? '')) return 'LB'
  if (['CB', 'DB', 'S', 'FS', 'SS'].includes(position ?? '')) return 'DB'
  return null
}

async function loadStats(season: number): Promise<Map<string, DefensiveStats>> {
  const statsUrl = `https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_${season}.csv`
  const response = await fetch(statsUrl, { next: { revalidate: 21600 } })
  if (!response.ok) return new Map()

  const [headerLine, ...lines] = (await response.text()).split(/\r?\n/)
  if (!headerLine) return new Map()
  const headers = parseCsvLine(headerLine)
  const indexes = (names: string[]) => names.map((name) => headers.indexOf(name)).filter((index) => index >= 0)
  const firstIndex = (names: string[]) => {
    const index = names.map((name) => headers.indexOf(name)).find((candidate) => candidate >= 0)
    return index === undefined ? [] : [index]
  }
  const column = (name: string) => headers.indexOf(name)
  const idIndex = column('player_id')
  const seasonTypeIndex = column('season_type')
  const seasonIndex = column('season')
  const fields = {
    soloTackles: indexes(['def_tackles_solo']),
    assistedTackles: firstIndex(['def_tackle_assists', 'def_tackles_with_assist']),
    sacks: indexes(['def_sacks']),
    sackYards: indexes(['def_sack_yards']),
    tacklesForLoss: indexes(['def_tackles_for_loss']),
    quarterbackHits: indexes(['def_qb_hits']),
    interceptions: indexes(['def_interceptions']),
    interceptionYards: indexes(['def_interception_yards']),
    passesDefended: indexes(['def_pass_defended']),
    forcedFumbles: firstIndex(['def_fumbles_forced', 'def_forced_fumbles']),
    fumblesRecovered: indexes(['fumble_recovery_own', 'fumble_recovery_opp']).length ? indexes(['fumble_recovery_own', 'fumble_recovery_opp']) : firstIndex(['def_fumbles_rec']),
    fumbleRecoveryYards: indexes(['fumble_recovery_yards_own', 'fumble_recovery_yards_opp']),
    safeties: indexes(['def_safeties']),
    defensiveTouchdowns: indexes(['def_tds']),
    missedTackles: indexes(['def_missed_tackles']),
  }
  const stats = new Map<string, DefensiveStats>()

  for (const line of lines) {
    if (!line) continue
    const row = parseCsvLine(line)
    const id = row[idIndex]
    if (!id || (seasonIndex >= 0 && row[seasonIndex] !== String(season)) || (seasonTypeIndex >= 0 && row[seasonTypeIndex] !== 'REG')) continue
    const current = stats.get(id) ?? {
      games: 0, soloTackles: 0, assistedTackles: 0, tackles: 0, sacks: 0, sackYards: 0,
      tacklesForLoss: 0, quarterbackHits: 0, interceptions: 0, interceptionYards: 0, passesDefended: 0,
      forcedFumbles: 0, fumblesRecovered: 0, fumbleRecoveryYards: 0, safeties: 0, defensiveTouchdowns: 0, missedTackles: 0,
    }
    current.games += 1
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) current[key] += metric(row, fields[key])
    current.tackles = current.soloTackles + current.assistedTackles
    stats.set(id, current)
  }
  return stats
}

export async function GET() {
  const season = 2026
  try {
    const [playersResponse, stats] = await Promise.all([
      fetch('https://api.sleeper.app/v1/players/nfl', { next: { revalidate: 86400 } }),
      loadStats(season),
    ])
    if (!playersResponse.ok) throw new Error(`NFL player feed returned ${playersResponse.status}`)
    const roster = (await playersResponse.json()) as Record<string, SleeperPlayer>
    const players = Object.values(roster).flatMap((player): NflPlayer[] => {
      const group = groupPosition(player.position)
      const name = player.full_name || [player.first_name, player.last_name].filter(Boolean).join(' ')
      if (!player.active || !player.team || !group || !name) return []
      const gsisId = player.gsis_id ?? ''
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
        stats: stats.get(gsisId) ?? {
          games: 0, soloTackles: 0, assistedTackles: 0, tackles: 0, sacks: 0, sackYards: 0,
          tacklesForLoss: 0, quarterbackHits: 0, interceptions: 0, interceptionYards: 0, passesDefended: 0,
          forcedFumbles: 0, fumblesRecovered: 0, fumbleRecoveryYards: 0, safeties: 0, defensiveTouchdowns: 0, missedTackles: 0,
        },
      }]
    }).sort((a, b) => a.name.localeCompare(b.name))

    return NextResponse.json({ season, statsThrough: stats.size ? 'nflverse weekly regular-season data' : 'No regular-season stats released yet', players }, {
      headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' },
    })
  } catch (error) {
    return NextResponse.json({ error: 'NFL player data is temporarily unavailable.', detail: error instanceof Error ? error.message : 'Unknown data source error' }, { status: 502 })
  }
}
