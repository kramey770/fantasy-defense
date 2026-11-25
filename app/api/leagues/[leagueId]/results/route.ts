import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { GET as loadPlayerFeed } from '@/app/api/players/route'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { leagueMatchups, leagueMembers, leagueRosterEntries, leagues } from '@/lib/db/schema'
import { calculateLeagueIdpPoints } from '@/lib/league/scoring'
import type { NflPlayer } from '@/lib/league/types'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ leagueId: string }> }
type PlayerFeed = { statsThroughWeek: number | null; matchups: { week: number | null }; players: NflPlayer[] }

export async function POST(_request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to finalize league results.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params

  const [access] = await db.select({ role: leagueMembers.role }).from(leagueMembers).where(and(
    eq(leagueMembers.leagueId, leagueId),
    eq(leagueMembers.userId, user.id),
  )).limit(1)
  if (!access) return NextResponse.json({ error: 'You are not a member of this league.' }, { status: 403 })
  if (access.role !== 'commissioner') return NextResponse.json({ error: 'Only the commissioner can finalize results.' }, { status: 403 })

  const feedResponse = await loadPlayerFeed()
  if (!feedResponse.ok) return NextResponse.json({ error: 'Current NFL player statistics are unavailable.' }, { status: 503 })
  const feed = await feedResponse.json() as PlayerFeed

  try {
    const result = await db.transaction(async (tx) => {
      const [league] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for('update').limit(1)
      if (!league) throw new Error('League not found.')
      const [manager] = await tx.select().from(leagueMembers).where(and(
        eq(leagueMembers.leagueId, leagueId),
        eq(leagueMembers.userId, user.id),
      )).limit(1)
      if (!manager) throw new Error('You are not a member of this league.')
      if (manager.role !== 'commissioner') throw new Error('Only the commissioner can finalize results.')
      if (league.draftStatus !== 'complete') throw new Error('Complete the weekly draft before finalizing results.')
      if (feed.statsThroughWeek === null || feed.statsThroughWeek < league.currentWeek || (feed.matchups.week !== null && feed.matchups.week <= league.currentWeek)) {
        throw new Error('NFL games for this week are not all final yet.')
      }

      const matchups = await tx.select().from(leagueMatchups).where(and(
        eq(leagueMatchups.leagueId, leagueId),
        eq(leagueMatchups.week, league.currentWeek),
      ))
      if (!matchups.length) throw new Error('No fantasy matchups are scheduled for this week.')
      if (matchups.some((matchup) => matchup.isFinal)) throw new Error('Results have already been finalized for this week.')
      const roster = await tx.select().from(leagueRosterEntries).where(and(
        eq(leagueRosterEntries.leagueId, leagueId),
        eq(leagueRosterEntries.week, league.currentWeek),
      ))
      const playersById = new Map(feed.players.map((player) => [player.id, player]))
      const memberScores = new Map<string, number>()
      for (const entry of roster) {
        if (!entry.slot) continue
        const player = playersById.get(entry.playerId)
        const weekly = player?.weeklyStats?.find((item) => item.week === league.currentWeek)
        memberScores.set(entry.memberId, (memberScores.get(entry.memberId) ?? 0) + (weekly ? calculateLeagueIdpPoints(weekly.stats, league.scoring) : 0))
      }

      for (const matchup of matchups) {
        const homePoints = memberScores.get(matchup.homeMemberId) ?? 0
        const awayPoints = memberScores.get(matchup.awayMemberId) ?? 0
        await tx.update(leagueMatchups).set({ homePoints, awayPoints, isFinal: true }).where(eq(leagueMatchups.id, matchup.id))
        const [home] = await tx.select().from(leagueMembers).where(eq(leagueMembers.id, matchup.homeMemberId)).limit(1)
        const [away] = await tx.select().from(leagueMembers).where(eq(leagueMembers.id, matchup.awayMemberId)).limit(1)
        if (!home || !away) throw new Error('A matchup manager is no longer in this league.')
        const homeResult = homePoints === awayPoints ? 'ties' : homePoints > awayPoints ? 'wins' : 'losses'
        const awayResult = homePoints === awayPoints ? 'ties' : awayPoints > homePoints ? 'wins' : 'losses'
        await tx.update(leagueMembers).set({
          [homeResult]: home[homeResult] + 1,
          pointsFor: home.pointsFor + homePoints,
          pointsAgainst: home.pointsAgainst + awayPoints,
        }).where(eq(leagueMembers.id, home.id))
        await tx.update(leagueMembers).set({
          [awayResult]: away[awayResult] + 1,
          pointsFor: away.pointsFor + awayPoints,
          pointsAgainst: away.pointsAgainst + homePoints,
        }).where(eq(leagueMembers.id, away.id))
      }
      return { week: league.currentWeek, finalizedMatchups: matchups.length }
    })
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not finalize league results.'
    const status = /not found/i.test(message) ? 404 : /not a member|only the commissioner/i.test(message) ? 403 : /not all final|already been finalized|no fantasy matchups|complete the weekly/i.test(message) ? 409 : 500
    if (status === 500) console.error('Failed to finalize league results:', error)
    return NextResponse.json({ error: message }, { status })
  }
}
