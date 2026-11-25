import { createHash, randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { leagueInvites, leagueMembers, leagues } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ leagueId: string }> }

async function commissioner(leagueId: string, userId: string) {
  const [member] = await db.select({ role: leagueMembers.role }).from(leagueMembers)
    .where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId))).limit(1)
  return member?.role === 'commissioner'
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to manage invites.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params
  if (!await commissioner(leagueId, user.id)) return NextResponse.json({ error: 'Only the league commissioner can manage invites.' }, { status: 403 })

  const invites = await db.select({
    expiresAt: leagueInvites.expiresAt,
    revokedAt: leagueInvites.revokedAt,
    uses: leagueInvites.uses,
    maxUses: leagueInvites.maxUses,
    createdAt: leagueInvites.createdAt,
  }).from(leagueInvites).where(eq(leagueInvites.leagueId, leagueId))
  return NextResponse.json({ invites })
}

export async function POST(request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to create an invite.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params
  if (!await commissioner(leagueId, user.id)) return NextResponse.json({ error: 'Only the league commissioner can create invites.' }, { status: 403 })

  try {
    const [league] = await db.select().from(leagues).where(eq(leagues.id, leagueId)).limit(1)
    if (!league) return NextResponse.json({ error: 'League not found.' }, { status: 404 })
    const members = await db.select({ id: leagueMembers.id }).from(leagueMembers).where(eq(leagueMembers.leagueId, leagueId))
    const availableSpots = league.teamLimit - members.length
    if (availableSpots <= 0) return NextResponse.json({ error: 'This league is full.' }, { status: 409 })

    const token = randomUUID()
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    await db.insert(leagueInvites).values({
      tokenHash: createHash('sha256').update(token).digest('hex'),
      leagueId,
      createdBy: user.id,
      expiresAt,
      maxUses: availableSpots,
    })
    const origin = new URL(request.url).origin
    return NextResponse.json({ inviteUrl: `${origin}/join?token=${token}`, expiresAt }, { status: 201 })
  } catch (error) {
    console.error('Failed to create league invite:', error)
    return NextResponse.json({ error: 'Could not create an invite link.' }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to revoke invites.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params
  if (!await commissioner(leagueId, user.id)) return NextResponse.json({ error: 'Only the league commissioner can revoke invites.' }, { status: 403 })

  let token = ''
  try {
    const body: unknown = await request.json()
    if (body && typeof body === 'object' && typeof (body as Record<string, unknown>).token === 'string') {
      token = (body as Record<string, string>).token
    }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }
  if (!/^[\da-f-]{36}$/i.test(token)) return NextResponse.json({ error: 'Provide a valid invite token.' }, { status: 400 })
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const [revoked] = await db.update(leagueInvites).set({ revokedAt: new Date() })
    .where(and(eq(leagueInvites.leagueId, leagueId), eq(leagueInvites.tokenHash, tokenHash), eq(leagueInvites.createdBy, user.id)))
    .returning({ tokenHash: leagueInvites.tokenHash })
  if (!revoked) return NextResponse.json({ error: 'Invite not found.' }, { status: 404 })
  return NextResponse.json({ revoked: true })
}
