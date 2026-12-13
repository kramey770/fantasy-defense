import { NextResponse } from 'next/server'
import { and, desc, eq } from 'drizzle-orm'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { hasPostgresError } from '@/lib/db/errors'
import { leagueChatMessages, leagueMembers } from '@/lib/db/schema'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ leagueId: string }> }

async function getMembership(leagueId: string, userId: string) {
  const [member] = await db.select({
    id: leagueMembers.id,
    displayName: leagueMembers.displayName,
    teamName: leagueMembers.teamName,
    primaryColor: leagueMembers.primaryColor,
    secondaryColor: leagueMembers.secondaryColor,
  }).from(leagueMembers).where(and(
    eq(leagueMembers.leagueId, leagueId),
    eq(leagueMembers.userId, userId),
  )).limit(1)
  return member
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to view league chat.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })

  try {
    const { leagueId } = await params
    const member = await getMembership(leagueId, user.id)
    if (!member) return NextResponse.json({ error: 'You are not a member of this league.' }, { status: 403 })
    const latest = await db.select({
      id: leagueChatMessages.id,
      memberId: leagueChatMessages.memberId,
      message: leagueChatMessages.message,
      createdAt: leagueChatMessages.createdAt,
      displayName: leagueMembers.displayName,
      teamName: leagueMembers.teamName,
      primaryColor: leagueMembers.primaryColor,
      secondaryColor: leagueMembers.secondaryColor,
    }).from(leagueChatMessages).innerJoin(leagueMembers, eq(leagueChatMessages.memberId, leagueMembers.id))
      .where(eq(leagueChatMessages.leagueId, leagueId))
      .orderBy(desc(leagueChatMessages.createdAt)).limit(50)
    return NextResponse.json({ messages: latest.reverse() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (hasPostgresError(error, '42P01', 'league_chat_messages')) {
      return NextResponse.json({ error: 'Apply database migration 0011_league_chat_messages.sql to enable league chat.' }, { status: 503 })
    }
    console.error('Failed to load league chat:', error)
    return NextResponse.json({ error: 'Could not load league chat.' }, { status: 503 })
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to post in league chat.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })

  let message = ''
  try {
    const body: unknown = await request.json()
    if (!body || typeof body !== 'object' || !('message' in body) || typeof body.message !== 'string') {
      return NextResponse.json({ error: 'Enter a message to post.' }, { status: 400 })
    }
    message = body.message.trim()
  } catch {
    return NextResponse.json({ error: 'Invalid message request.' }, { status: 400 })
  }
  if (!message || message.length > 500) return NextResponse.json({ error: 'Messages must be 1 to 500 characters.' }, { status: 400 })

  try {
    const { leagueId } = await params
    const member = await getMembership(leagueId, user.id)
    if (!member) return NextResponse.json({ error: 'You are not a member of this league.' }, { status: 403 })
    const [saved] = await db.insert(leagueChatMessages).values({ leagueId, memberId: member.id, message }).returning({
      id: leagueChatMessages.id,
      memberId: leagueChatMessages.memberId,
      message: leagueChatMessages.message,
      createdAt: leagueChatMessages.createdAt,
    })
    if (!saved) return NextResponse.json({ error: 'Could not save your message.' }, { status: 500 })
    return NextResponse.json({ message: { ...saved, ...member } }, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (hasPostgresError(error, '42P01', 'league_chat_messages')) {
      return NextResponse.json({ error: 'Apply database migration 0011_league_chat_messages.sql to enable league chat.' }, { status: 503 })
    }
    console.error('Failed to post league chat message:', error)
    return NextResponse.json({ error: 'Could not post your message.' }, { status: 503 })
  }
}