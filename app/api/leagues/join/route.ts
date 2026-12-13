import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { leagueInvites, leagueMembers, leagues } from '@/lib/db/schema'
import { getDefaultLeagueTeamAppearance } from '@/lib/team-customization'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to join a league.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })

  let token = ''
  let teamName = ''
  try {
    const body: unknown = await request.json()
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid invite details.' }, { status: 400 })
    const fields = body as Record<string, unknown>
    token = typeof fields.token === 'string' ? fields.token.trim() : ''
    teamName = typeof fields.teamName === 'string' ? fields.teamName.trim() : ''
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }
  if (!/^[\da-f-]{36}$/i.test(token) || !teamName || teamName.length > 60) {
    return NextResponse.json({ error: 'Provide a valid invite link and team name.' }, { status: 400 })
  }

  const tokenHash = createHash('sha256').update(token).digest('hex')
  try {
    const member = await db.transaction(async (tx) => {
      const [invite] = await tx.select().from(leagueInvites).where(eq(leagueInvites.tokenHash, tokenHash)).for('update').limit(1)
      if (!invite || invite.revokedAt || invite.expiresAt <= new Date() || invite.uses >= invite.maxUses) {
        throw new Error('This invite link is invalid, expired, or already used.')
      }
      const [league] = await tx.select().from(leagues).where(eq(leagues.id, invite.leagueId)).for('update').limit(1)
      if (!league) throw new Error('This league no longer exists.')
      if (league.draftStatus !== 'scheduled') throw new Error('This league is not accepting managers during an active or completed draft.')
      const [existing] = await tx.select({ id: leagueMembers.id }).from(leagueMembers).where(and(eq(leagueMembers.leagueId, league.id), eq(leagueMembers.userId, user.id))).limit(1)
      if (existing) throw new Error('You are already a member of this league.')
      const members = await tx.select({ id: leagueMembers.id }).from(leagueMembers)
        .where(eq(leagueMembers.leagueId, league.id))
        .orderBy(asc(leagueMembers.joinedAt), asc(leagueMembers.id))
      if (members.length >= league.teamLimit) throw new Error('This league is full.')
      const appearance = getDefaultLeagueTeamAppearance(members.length + 1)
      const [joined] = await tx.insert(leagueMembers).values({
        leagueId: league.id,
        userId: user.id,
        displayName: user.name,
        teamName,
        role: 'manager',
        primaryColor: appearance.primaryColor,
        secondaryColor: appearance.secondaryColor,
      }).returning()
      if (!joined) throw new Error('Could not join this league.')
      await tx.update(leagueInvites)
        .set({ uses: sql`${leagueInvites.uses} + 1` })
        .where(eq(leagueInvites.tokenHash, tokenHash))
      return joined
    })
    return NextResponse.json({ member }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not join this league.'
    const status = /invite link|already a member|full|no longer exists|not accepting managers/i.test(message) ? 400 : 500
    if (status === 500) console.error('Failed to join league:', error)
    return NextResponse.json({ error: message }, { status })
  }
}
