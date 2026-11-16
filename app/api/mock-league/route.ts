import { NextResponse } from 'next/server'
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { mockLeagueState } from '@/lib/db/schema'
import { applyLeagueAction, createInitialLeague } from '@/lib/league/state'
import type { LeagueAction } from '@/lib/league/types'

export const dynamic = 'force-dynamic'

async function ensureLeague() {
  await db.insert(mockLeagueState).values({ id: 'demo', payload: createInitialLeague() }).onConflictDoNothing()
  const [row] = await db.select({ payload: mockLeagueState.payload, revision: mockLeagueState.revision }).from(mockLeagueState).where(eq(mockLeagueState.id, 'demo')).limit(1)
  if (!row) throw new Error('Mock league state is unavailable.')
  return row
}

export async function GET() {
  try {
    const league = await ensureLeague()
    return NextResponse.json({ ...league.payload, revision: league.revision }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: 'The mock league is temporarily unavailable.' }, { status: 503 })
  }
}

function parseAction(value: unknown): LeagueAction | null {
  if (!value || typeof value !== 'object') return null
  const action = value as Record<string, unknown>
  if (action.type === 'start-draft' || action.type === 'next-week' || action.type === 'reset') return { type: action.type }
  if (action.type === 'move-player' && typeof action.playerId === 'string' && (typeof action.slot === 'string' || action.slot === null)) return { type: 'move-player', playerId: action.playerId.slice(0, 40), slot: action.slot }
  if (action.type === 'release-player' && typeof action.playerId === 'string') return { type: 'release-player', playerId: action.playerId.slice(0, 40) }
  if (action.type === 'pick' && action.player && typeof action.player === 'object') {
    const player = action.player as Record<string, unknown>
    if (typeof player.id !== 'string' || typeof player.name !== 'string' || typeof player.team !== 'string' || typeof player.position !== 'string' || !['DL', 'LB', 'DB'].includes(String(player.group))) return null
    const stats = player.stats && typeof player.stats === 'object' ? player.stats as Record<string, unknown> : {}
    const statKeys = ['games', 'soloTackles', 'assistedTackles', 'tackles', 'sacks', 'sackYards', 'tacklesForLoss', 'quarterbackHits', 'interceptions', 'interceptionYards', 'passesDefended', 'forcedFumbles', 'fumblesRecovered', 'fumbleRecoveryYards', 'safeties', 'defensiveTouchdowns', 'missedTackles']
    const safeStats = Object.fromEntries(statKeys.map((key) => {
      const number = Number(stats[key])
      return [key, Number.isFinite(number) ? Math.max(0, Math.min(number, 10000)) : 0]
    }))
    return { type: 'pick', player: {
      id: player.id.slice(0, 40), name: player.name.slice(0, 100), team: player.team.slice(0, 5).toUpperCase(), position: player.position.slice(0, 8), group: player.group as 'DL' | 'LB' | 'DB',
      number: Number.isInteger(player.number) ? Number(player.number) : null, injuryStatus: typeof player.injuryStatus === 'string' ? player.injuryStatus.slice(0, 30) : 'Unknown',
      headshot: typeof player.headshot === 'string' && player.headshot.startsWith('https://') ? player.headshot.slice(0, 500) : null,
      height: typeof player.height === 'string' ? player.height.slice(0, 20) : null,
      weight: player.weight !== null && Number.isFinite(Number(player.weight)) ? Number(player.weight) : null,
      age: player.age !== null && Number.isFinite(Number(player.age)) ? Number(player.age) : null,
      college: typeof player.college === 'string' ? player.college.slice(0, 100) : null,
      stats: safeStats as unknown as import('@/lib/league/types').NflPlayer['stats'],
    } }
  }
  return null
}

export async function POST(request: Request) {
  const action = parseAction(await request.json().catch(() => null))
  if (!action) return NextResponse.json({ error: 'Invalid league action.' }, { status: 400 })

  try {
    const updated = await db.transaction(async (tx) => {
      await tx.insert(mockLeagueState).values({ id: 'demo', payload: createInitialLeague() }).onConflictDoNothing()
      const [row] = await tx.select({ payload: mockLeagueState.payload }).from(mockLeagueState).where(eq(mockLeagueState.id, 'demo')).for('update').limit(1)
      if (!row) throw new Error('Mock league state is unavailable.')
      const payload = applyLeagueAction(row.payload, action)
      const [saved] = await tx.update(mockLeagueState).set({ payload, revision: sql`${mockLeagueState.revision} + 1`, updatedAt: new Date() }).where(eq(mockLeagueState.id, 'demo')).returning({ payload: mockLeagueState.payload, revision: mockLeagueState.revision })
      return saved
    })
    return NextResponse.json({ ...updated.payload, revision: updated.revision }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not update the mock league.' }, { status: 400 })
  }
}
