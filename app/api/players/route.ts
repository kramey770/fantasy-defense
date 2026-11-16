import { NextResponse } from 'next/server'

type SleeperPlayer = {
  player_id: string
  full_name?: string
  first_name?: string
  last_name?: string
  team?: string | null
  position?: string
  fantasy_positions?: string[] | null
  active?: boolean
  status?: string
  gsis_id?: string | null
  number?: number | null
  injury_status?: string | null
  headshot?: string | null
}

type PlayerStats = {
  games: number
  tackles: number
  sacks: number
  interceptions: number
  forcedFumbles: number
  passDefended: number
  touchdowns: number
}

function parseCsvLine(line: string) {
  const values: string[] = []
  let value = ''
  let quoted = false
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"' && line[index + 1] === '"' && quoted) {
      value += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      values.push(value)
      value = ''
    } else {
      value += character
    }
  }
  values.push(value)
  return values
}

function numeric(value: string | undefined) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function groupPosition(position?: string): 'DL' | 'LB' | 'DB' | null {
  if (['DE', 'DT', 'NT', 'DL', 'EDGE'].includes(position ?? '')) return 'DL'
  if (['LB', 'ILB', 'OLB', 'MLB'].includes(position ?? '')) return 'LB'
  if (['CB', 'DB', 'S', 'FS', 'SS'].includes(position ?? '')) return 'DB'
  return null
}

async function loadStats(): Promise<Map<string, PlayerStats>> {
  const statsUrl = 'https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_2026.csv'
  const response = await fetch(statsUrl, { next: { revalidate: 21600 } })
  if (!response.ok) throw new Error(`NFL stats feed returned ${response.status}`)

  const csv = await response.text()
  const [headerLine, ...lines] = csv.split(/\r?\n/)
  if (!headerLine) return new Map()
  const headers = parseCsvLine(headerLine)
  const column = (name: string) => headers.indexOf(name)
  const idIndex = column('player_id')
  const seasonTypeIndex = column('season_type')
  const seasonIndex = column('season')
  const statColumns = {
    tackles: [column('def_tackles_solo'), column('def_tackles_with_assist'), column('def_tackle_assists')],
    sacks: column('def_sacks'),
    interceptions: column('def_interceptions'),
    forcedFumbles: column('def_fumbles_forced'),
    passDefended: column('def_pass_defended'),
    touchdowns: column('def_tds'),
  }
  const stats = new Map<string, PlayerStats>()

  for (const line of lines) {
    if (!line) continue
    const row = parseCsvLine(line)
    const id = row[idIndex]
    if (!id || (seasonIndex >= 0 && row[seasonIndex] !== '2026') || (seasonTypeIndex >= 0 && row[seasonTypeIndex] !== 'REG')) continue
    const current = stats.get(id) ?? { games: 0, tackles: 0, sacks: 0, interceptions: 0, forcedFumbles: 0, passDefended: 0, touchdowns: 0 }
    current.games += 1
    current.tackles += statColumns.tackles.reduce((sum, index) => sum + (index >= 0 ? numeric(row[index]) : 0), 0)
    current.sacks += statColumns.sacks >= 0 ? numeric(row[statColumns.sacks]) : 0
    current.interceptions += statColumns.interceptions >= 0 ? numeric(row[statColumns.interceptions]) : 0
    current.forcedFumbles += statColumns.forcedFumbles >= 0 ? numeric(row[statColumns.forcedFumbles]) : 0
    current.passDefended += statColumns.passDefended >= 0 ? numeric(row[statColumns.passDefended]) : 0
    current.touchdowns += statColumns.touchdowns >= 0 ? numeric(row[statColumns.touchdowns]) : 0
    stats.set(id, current)
  }
  return stats
}

export async function GET() {
  try {
    const [playersResponse, stats] = await Promise.all([
      fetch('https://api.sleeper.app/v1/players/nfl', { next: { revalidate: 86400 } }),
      loadStats(),
    ])
    if (!playersResponse.ok) throw new Error(`NFL player feed returned ${playersResponse.status}`)
    const sleeperPlayers = (await playersResponse.json()) as Record<string, SleeperPlayer>
    const players = Object.values(sleeperPlayers)
      .filter((player) => player.active && player.team && groupPosition(player.position))
      .map((player) => ({
        id: player.player_id,
        name: player.full_name || [player.first_name, player.last_name].filter(Boolean).join(' '),
        team: player.team,
        position: player.position,
        group: groupPosition(player.position),
        number: player.number ?? null,
        injuryStatus: player.injury_status || 'Healthy',
        headshot: player.headshot || (player.gsis_id ? `https://static.www.nfl.com/image/upload/f_auto,q_auto/league/players/${player.gsis_id}.jpg` : null),
        stats: player.gsis_id ? stats.get(player.gsis_id) ?? null : null,
      }))
      .filter((player) => player.name)
      .sort((a, b) => a.name.localeCompare(b.name))

    return NextResponse.json({ season: 2026, statsThrough: 'Latest nflverse weekly release', players }, {
      headers: { 'Cache-Control': 'public, s-maxage=21600, stale-while-revalidate=86400' },
    })
  } catch (error) {
    return NextResponse.json({
      error: 'NFL player data is temporarily unavailable.',
      detail: error instanceof Error ? error.message : 'Unknown data source error',
    }, { status: 502 })
  }
}
