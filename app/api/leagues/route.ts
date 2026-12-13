import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { leagueMembers, leagues } from '@/lib/db/schema'
import { nextWednesday } from '@/lib/league/state'
import { DEFAULT_LEAGUE_SCORING } from '@/lib/league/scoring'
import { getDefaultLeagueTeamAppearance } from '@/lib/team-customization'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to view your leagues.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })

  try {
    const memberships = await db.select({
      leagueId: leagues.id,
      name: leagues.name,
      season: leagues.season,
      currentWeek: leagues.currentWeek,
      draftStatus: leagues.draftStatus,
      teamLimit: leagues.teamLimit,
      memberId: leagueMembers.id,
      teamName: leagueMembers.teamName,
      primaryColor: leagueMembers.primaryColor,
      secondaryColor: leagueMembers.secondaryColor,
      role: leagueMembers.role,
    }).from(leagueMembers)
      .innerJoin(leagues, eq(leagueMembers.leagueId, leagues.id))
      .where(eq(leagueMembers.userId, user.id))
    return NextResponse.json({ leagues: memberships }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Failed to list leagues:', error)
    return NextResponse.json({ error: 'Could not load leagues.' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to create a league.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== 'object') return NextResponse.json({ error: 'Invalid league details.' }, { status: 400 })
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const teamName = typeof body.teamName === 'string' ? body.teamName.trim() : ''
  const teamLimit = Number(body.teamLimit ?? 10)
  if (!name || name.length > 80 || !teamName || teamName.length > 60 || !Number.isInteger(teamLimit) || teamLimit < 2 || teamLimit > 16) {
    return NextResponse.json({ error: 'Provide a league name, team name, and a team count from 2 to 16.' }, { status: 400 })
  }

  try {
    const appearance = getDefaultLeagueTeamAppearance(1)
    const result = await db.transaction(async (tx) => {
      const [league] = await tx.insert(leagues).values({
        name,
        commissionerId: user.id,
        season: new Date().getUTCFullYear(),
        currentWeek: 1,
        teamLimit,
        rosterLimit: 17,
        formation: '4-3',
        draftStatus: 'scheduled',
        nextDraftAt: new Date(nextWednesday()),
        scoring: DEFAULT_LEAGUE_SCORING,
      }).returning()
      if (!league) throw new Error('League could not be created.')
      const [member] = await tx.insert(leagueMembers).values({
        leagueId: league.id,
        userId: user.id,
        displayName: user.name,
        teamName,
        role: 'commissioner',
        primaryColor: appearance.primaryColor,
        secondaryColor: appearance.secondaryColor,
      }).returning()
      if (!member) throw new Error('Commissioner team could not be created.')
      return { league, member }
    })
    return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Failed to create league:', error)
    return NextResponse.json({ error: 'Could not create league. Check that the name is available and retry.' }, { status: 500 })
  }
}
