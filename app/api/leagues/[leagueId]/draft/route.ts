import { NextResponse } from 'next/server'
import { and, asc, eq } from 'drizzle-orm'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { leagueDraftPicks, leagueMatchups, leagueMembers, leagueRosterEntries, leagues } from '@/lib/db/schema'
import { compatibleSlot, getStarterSlots, nextWednesday } from '@/lib/league/state'
import { buildRoundRobinPairings, snakeDraftMemberIndex } from '@/lib/league/scheduling'
import { getDefensivePositionGroup } from '@/lib/league/matchups'
import type { DefensiveFormation, DefensiveStats, NflPlayer } from '@/lib/league/types'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ leagueId: string }> }
type DraftAction =
  | { type: 'start' }
  | { type: 'pick'; playerId: string }
  | { type: 'move'; playerId: string; slot: string | null }
  | { type: 'release'; playerId: string }
  | { type: 'advance' }

const statKeys: (keyof DefensiveStats)[] = [
  'games', 'soloTackles', 'assistedTackles', 'tackles', 'sacks', 'sackYards', 'tacklesForLoss',
  'tacklesForLossYards', 'quarterbackHits', 'quarterbackHurries', 'quarterbackKnockdowns',
  'battedPasses', 'interceptions', 'interceptionYards', 'interceptionReturnTouchdowns',
  'interceptionReturns', 'passesDefended', 'defensiveTargets', 'defensiveCompletionsAllowed',
  'forcedFumbles', 'fumblesRecovered', 'fumbleRecoveryYards', 'safeties', 'defensiveTouchdowns',
  'missedTackles', 'specialTeamsTackles', 'specialTeamsAssistedTackles', 'blockedKicksPunts',
  'specialTeamsForcedFumbles', 'specialTeamsFumbleRecoveries', 'blitzes',
]
const emptyStats = (): DefensiveStats => Object.fromEntries(statKeys.map((key) => [key, 0])) as DefensiveStats

function parseAction(value: unknown): DraftAction | null {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  if (body.type === 'start' || body.type === 'advance') return { type: body.type }
  if (body.type === 'pick' && typeof body.playerId === 'string' && body.playerId.length <= 40) return { type: 'pick', playerId: body.playerId }
  if (body.type === 'release' && typeof body.playerId === 'string' && body.playerId.length <= 40) return { type: 'release', playerId: body.playerId }
  if (body.type === 'move' && typeof body.playerId === 'string' && body.playerId.length <= 40 && (typeof body.slot === 'string' || body.slot === null)) {
    return { type: 'move', playerId: body.playerId, slot: body.slot }
  }
  return null
}

async function loadCanonicalPlayer(playerId: string): Promise<NflPlayer | null> {
  const response = await fetch('https://api.sleeper.app/v1/players/nfl', { next: { revalidate: 86400 } })
  if (!response.ok) throw new Error(`NFL player feed returned ${response.status}.`)
  const players = await response.json() as Record<string, {
    player_id: string; full_name?: string; first_name?: string; last_name?: string; team?: string | null;
    position?: string; active?: boolean; number?: number | null; injury_status?: string | null;
    headshot?: string | null; height?: string | null; weight?: number | null; age?: number | null; college?: string | null;
  }>
  const source = players[playerId]
  if (!source || source.active === false || !source.team) return null
  const group = getDefensivePositionGroup(source.position)
  const name = source.full_name || [source.first_name, source.last_name].filter(Boolean).join(' ')
  if (!group || !name) return null
  return {
    id: source.player_id,
    name,
    team: source.team,
    position: source.position ?? group,
    group,
    number: source.number ?? null,
    injuryStatus: source.injury_status || 'Healthy',
    headshot: source.headshot || `https://sleepercdn.com/content/nfl/players/${source.player_id}.jpg`,
    height: source.height ?? null,
    weight: source.weight ?? null,
    age: source.age ?? null,
    college: source.college ?? null,
    stats: emptyStats(),
    weeklyStats: [],
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to manage this draft.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params

  let action: DraftAction | null
  try {
    action = parseAction(await request.json())
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }
  if (!action) return NextResponse.json({ error: 'Invalid draft action.' }, { status: 400 })

  let canonicalPlayer: NflPlayer | null = null
  if (action.type === 'pick') {
    try {
      canonicalPlayer = await loadCanonicalPlayer(action.playerId)
    } catch (error) {
      console.error('Unable to verify draft player:', error)
      return NextResponse.json({ error: 'Could not verify the selected NFL player.' }, { status: 503 })
    }
    if (!canonicalPlayer) return NextResponse.json({ error: 'Choose an active NFL defensive player.' }, { status: 400 })
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [league] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for('update').limit(1)
      if (!league) throw new Error('League not found.')
      const members = await tx.select().from(leagueMembers).where(eq(leagueMembers.leagueId, leagueId)).orderBy(asc(leagueMembers.joinedAt), asc(leagueMembers.id))
      const memberIndex = members.findIndex((member) => member.userId === user.id)
      if (memberIndex < 0) throw new Error('You are not a member of this league.')
      const member = members[memberIndex]

      if (action.type === 'start') {
        if (member.role !== 'commissioner') throw new Error('Only the commissioner can start the draft.')
        if (league.draftStatus !== 'scheduled') throw new Error('The draft is not scheduled.')
        if (members.length < 2) throw new Error('Invite at least one other manager before starting the draft.')
        await tx.update(leagues).set({ draftStatus: 'active', updatedAt: new Date() }).where(eq(leagues.id, leagueId))
        const existing = await tx.select({ id: leagueMatchups.id }).from(leagueMatchups)
          .where(and(eq(leagueMatchups.leagueId, leagueId), eq(leagueMatchups.week, league.currentWeek)))
        if (!existing.length) {
          const pairings = buildRoundRobinPairings(members, league.currentWeek)
          if (pairings.length) await tx.insert(leagueMatchups).values(pairings.map((pairing) => ({ leagueId, week: league.currentWeek, ...pairing })))
        }
        return { status: 'active' as const }
      }

      if (action.type === 'advance') {
        if (member.role !== 'commissioner') throw new Error('Only the commissioner can advance the league.')
        if (league.draftStatus !== 'complete') throw new Error('Complete the weekly draft before advancing.')
        if (league.currentWeek >= 18) throw new Error('The regular season is complete.')
        const matchups = await tx.select({ isFinal: leagueMatchups.isFinal }).from(leagueMatchups).where(and(
          eq(leagueMatchups.leagueId, leagueId),
          eq(leagueMatchups.week, league.currentWeek),
        ))
        if (!matchups.length || matchups.some((matchup) => !matchup.isFinal)) {
          throw new Error('Finalize every matchup before advancing to the next week.')
        }
        await tx.update(leagues).set({
          currentWeek: league.currentWeek + 1,
          draftStatus: 'scheduled',
          nextDraftAt: new Date(nextWednesday()),
          updatedAt: new Date(),
        }).where(eq(leagues.id, leagueId))
        return { status: 'scheduled' as const, week: league.currentWeek + 1 }
      }

      if (action.type === 'pick') {
        if (league.draftStatus !== 'active') throw new Error('The weekly draft is not active.')
        const picks = await tx.select({ pickNumber: leagueDraftPicks.pickNumber }).from(leagueDraftPicks)
          .where(and(eq(leagueDraftPicks.leagueId, leagueId), eq(leagueDraftPicks.week, league.currentWeek)))
        const pickIndex = picks.length
        const expectedMember = members[snakeDraftMemberIndex(pickIndex, members.length)]
        if (!expectedMember || expectedMember.id !== member.id) throw new Error('It is another manager’s turn.')
        if (pickIndex >= league.rosterLimit * members.length) throw new Error('This week’s draft is complete.')
        const [alreadyPicked] = await tx.select({ id: leagueDraftPicks.id }).from(leagueDraftPicks)
          .where(and(eq(leagueDraftPicks.leagueId, leagueId), eq(leagueDraftPicks.week, league.currentWeek), eq(leagueDraftPicks.playerId, canonicalPlayer!.id))).limit(1)
        if (alreadyPicked) throw new Error('That player has already been drafted.')
        const roster = await tx.select({ slot: leagueRosterEntries.slot }).from(leagueRosterEntries)
          .where(and(eq(leagueRosterEntries.leagueId, leagueId), eq(leagueRosterEntries.week, league.currentWeek), eq(leagueRosterEntries.memberId, member.id)))
        if (roster.length >= league.rosterLimit) throw new Error('Your roster is full.')
        const slots = getStarterSlots(member.formation as DefensiveFormation)
        const occupied = new Set(roster.flatMap((entry) => entry.slot ? [entry.slot] : []))
        const slot = slots.find((candidate) => !occupied.has(candidate) && compatibleSlot(canonicalPlayer!, candidate)) ?? null
        const round = Math.floor(pickIndex / members.length) + 1
        const pickNumber = pickIndex + 1
        await tx.insert(leagueDraftPicks).values({
          leagueId,
          memberId: member.id,
          week: league.currentWeek,
          pickNumber,
          round,
          playerId: canonicalPlayer!.id,
          player: canonicalPlayer!,
        })
        await tx.insert(leagueRosterEntries).values({
          leagueId,
          memberId: member.id,
          week: league.currentWeek,
          playerId: canonicalPlayer!.id,
          slot,
          player: canonicalPlayer!,
        })
        if (pickNumber >= league.rosterLimit * members.length) {
          await tx.update(leagues).set({ draftStatus: 'complete', updatedAt: new Date() }).where(eq(leagues.id, leagueId))
        }
        return { status: pickNumber >= league.rosterLimit * members.length ? 'complete' as const : 'active' as const, pickNumber }
      }

      if (action.type === 'move') {
        const [finalized] = await tx.select({ id: leagueMatchups.id }).from(leagueMatchups).where(and(
          eq(leagueMatchups.leagueId, leagueId),
          eq(leagueMatchups.week, league.currentWeek),
          eq(leagueMatchups.isFinal, true),
        )).limit(1)
        if (finalized) throw new Error('This week’s lineup is locked after results are finalized.')
        const [entry] = await tx.select().from(leagueRosterEntries).where(and(
          eq(leagueRosterEntries.leagueId, leagueId),
          eq(leagueRosterEntries.week, league.currentWeek),
          eq(leagueRosterEntries.memberId, member.id),
          eq(leagueRosterEntries.playerId, action.playerId),
        )).limit(1)
        if (!entry) throw new Error('That player is not on your roster.')
        if (action.slot !== null) {
          const slots = getStarterSlots(member.formation as DefensiveFormation)
          const group = entry.player.group
          if (!slots.includes(action.slot) || !action.slot.startsWith(group)) throw new Error('That player is not eligible for this slot.')
          const [taken] = await tx.select({ id: leagueRosterEntries.id }).from(leagueRosterEntries).where(and(
            eq(leagueRosterEntries.leagueId, leagueId),
            eq(leagueRosterEntries.week, league.currentWeek),
            eq(leagueRosterEntries.memberId, member.id),
            eq(leagueRosterEntries.slot, action.slot),
          )).limit(1)
          if (taken && taken.id !== entry.id) throw new Error('That starter slot is already occupied.')
        }
        await tx.update(leagueRosterEntries).set({ slot: action.slot }).where(eq(leagueRosterEntries.id, entry.id))
        return { status: 'updated' as const }
      }

      const [finalized] = await tx.select({ id: leagueMatchups.id }).from(leagueMatchups).where(and(
        eq(leagueMatchups.leagueId, leagueId),
        eq(leagueMatchups.week, league.currentWeek),
        eq(leagueMatchups.isFinal, true),
      )).limit(1)
      if (finalized) throw new Error('This week’s roster is locked after results are finalized.')
      const [released] = await tx.delete(leagueRosterEntries).where(and(
        eq(leagueRosterEntries.leagueId, leagueId),
        eq(leagueRosterEntries.week, league.currentWeek),
        eq(leagueRosterEntries.memberId, member.id),
        eq(leagueRosterEntries.playerId, action.playerId),
      )).returning({ id: leagueRosterEntries.id })
      if (!released) throw new Error('That player is not on your roster.')
      return { status: 'updated' as const }
    })
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not update the league draft.'
    const status = /not found/i.test(message) ? 404 : /not a member|another manager|only the commissioner/i.test(message) ? 403 : /finalize every matchup|locked after results/i.test(message) ? 409 : 400
    if (status === 400 && !/draft|player|roster|slot|regular season|weekly/i.test(message)) console.error('Failed to update league draft:', error)
    return NextResponse.json({ error: message }, { status })
  }
}
