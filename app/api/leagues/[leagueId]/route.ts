import { NextResponse } from 'next/server'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { db, isLeagueDbConfigured } from '@/lib/db'
import { hasPostgresError } from '@/lib/db/errors'
import { leagueDraftPicks, leagueMatchups, leagueMemberCustomizations, leagueMembers, leagueRosterEntries, leagues } from '@/lib/db/schema'
import { compatibleSlot, getStarterSlots } from '@/lib/league/state'
import { buildRoundRobinPairings } from '@/lib/league/scheduling'
import { AVAILABLE_PLAYER_STATS, DEFAULT_LEAGUE_SCORING, leagueScoringEnableKey } from '@/lib/league/scoring'
import { areFeaturedPlayersAvailable, DEFAULT_TEAM_CUSTOMIZATION, getDefaultLeagueTeamAppearance, isTeamHexColor, isTeamImageLibraryPath, isValidFeaturedPlayerSelection, TEAM_TAGLINE_MAX_LENGTH, type TeamCustomization } from '@/lib/team-customization'
import type { DefensiveFormation } from '@/lib/league/types'

export const dynamic = 'force-dynamic'

type RouteContext = { params: Promise<{ leagueId: string }> }
const scoringKeys = Object.keys(DEFAULT_LEAGUE_SCORING)
const leagueScoringEnableKeys = AVAILABLE_PLAYER_STATS.map(({ key }) => leagueScoringEnableKey(key))

async function startDueDraft(leagueId: string) {
  await db.transaction(async (tx) => {
    const [league] = await tx.select().from(leagues).where(eq(leagues.id, leagueId)).for('update').limit(1)
    if (!league || league.draftStatus !== 'scheduled' || league.nextDraftAt > new Date()) return
    const members = await tx.select({ id: leagueMembers.id }).from(leagueMembers)
      .where(eq(leagueMembers.leagueId, leagueId)).orderBy(asc(leagueMembers.joinedAt), asc(leagueMembers.id))
    if (members.length < 2) return
    await tx.update(leagues).set({ draftStatus: 'active', updatedAt: new Date() }).where(eq(leagues.id, leagueId))
    const [existing] = await tx.select({ id: leagueMatchups.id }).from(leagueMatchups).where(and(
      eq(leagueMatchups.leagueId, leagueId),
      eq(leagueMatchups.week, league.currentWeek),
    )).limit(1)
    if (!existing) {
      const pairings = buildRoundRobinPairings(members, league.currentWeek)
      if (pairings.length) await tx.insert(leagueMatchups).values(pairings.map((pairing) => ({ leagueId, week: league.currentWeek, ...pairing })))
    }
  })
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to view this league.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params

  try {
    const [membership] = await db.select({
      id: leagueMembers.id,
      role: leagueMembers.role,
      formation: leagueMembers.formation,
    })
      .from(leagueMembers).where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, user.id))).limit(1)
    if (!membership) return NextResponse.json({ error: 'You are not a member of this league.' }, { status: 403 })
    const [draftSchedule] = await db.select({ draftStatus: leagues.draftStatus, nextDraftAt: leagues.nextDraftAt })
      .from(leagues).where(eq(leagues.id, leagueId)).limit(1)
    if (draftSchedule?.draftStatus === 'scheduled' && draftSchedule.nextDraftAt <= new Date()) {
      await startDueDraft(leagueId)
    }
    const [league] = await db.select({
      id: leagues.id,
      name: leagues.name,
      season: leagues.season,
      currentWeek: leagues.currentWeek,
      teamLimit: leagues.teamLimit,
      rosterLimit: leagues.rosterLimit,
      draftStatus: leagues.draftStatus,
      nextDraftAt: leagues.nextDraftAt,
      scoring: leagues.scoring,
    }).from(leagues).where(eq(leagues.id, leagueId)).limit(1)
    if (!league) return NextResponse.json({ error: 'League not found.' }, { status: 404 })
    const members = await db.select({
      id: leagueMembers.id,
      displayName: leagueMembers.displayName,
      teamName: leagueMembers.teamName,
      primaryColor: leagueMembers.primaryColor,
      secondaryColor: leagueMembers.secondaryColor,
      role: leagueMembers.role,
      formation: leagueMembers.formation,
      wins: leagueMembers.wins,
      losses: leagueMembers.losses,
      ties: leagueMembers.ties,
      pointsFor: leagueMembers.pointsFor,
      pointsAgainst: leagueMembers.pointsAgainst,
    }).from(leagueMembers).where(eq(leagueMembers.leagueId, leagueId)).orderBy(asc(leagueMembers.joinedAt), asc(leagueMembers.id))
    const [roster, picks, matchups, rosterHistory] = await Promise.all([
      db.select({
        memberId: leagueRosterEntries.memberId,
        playerId: leagueRosterEntries.playerId,
        slot: leagueRosterEntries.slot,
        player: leagueRosterEntries.player,
      }).from(leagueRosterEntries)
        .where(and(eq(leagueRosterEntries.leagueId, leagueId), eq(leagueRosterEntries.week, league.currentWeek))),
      db.select({
        memberId: leagueDraftPicks.memberId,
        number: leagueDraftPicks.pickNumber,
        round: leagueDraftPicks.round,
        player: leagueDraftPicks.player,
      }).from(leagueDraftPicks)
        .where(and(eq(leagueDraftPicks.leagueId, leagueId), eq(leagueDraftPicks.week, league.currentWeek))),
      db.select().from(leagueMatchups)
        .where(eq(leagueMatchups.leagueId, leagueId))
        .orderBy(asc(leagueMatchups.week)),
      db.select({
        week: leagueRosterEntries.week,
        memberId: leagueRosterEntries.memberId,
        playerId: leagueRosterEntries.playerId,
        slot: leagueRosterEntries.slot,
      }).from(leagueRosterEntries)
        .where(eq(leagueRosterEntries.leagueId, leagueId))
        .orderBy(asc(leagueRosterEntries.week)),
    ])
    const currentMember = members.find((member) => member.id === membership.id)
    const currentMemberSlot = members.findIndex((member) => member.id === membership.id) + 1
    const currentAppearance = getDefaultLeagueTeamAppearance(currentMemberSlot)
    let customization: TeamCustomization = {
      ...DEFAULT_TEAM_CUSTOMIZATION,
      primaryColor: currentMember?.primaryColor ?? currentAppearance.primaryColor,
      secondaryColor: currentMember?.secondaryColor ?? currentAppearance.secondaryColor,
    }
    let customizationWarning: string | null = null
    let memberCustomizations: { memberId: string; teamImagePath: string | null }[] = []
    try {
      const [savedCustomization] = await db.select().from(leagueMemberCustomizations)
        .where(eq(leagueMemberCustomizations.memberId, membership.id)).limit(1)
      memberCustomizations = await db.select({
        memberId: leagueMemberCustomizations.memberId,
        teamImagePath: leagueMemberCustomizations.teamImagePath,
      }).from(leagueMemberCustomizations).where(inArray(leagueMemberCustomizations.memberId, members.map((member) => member.id)))
      customization = { ...customization, ...savedCustomization }
    } catch (error) {
      if (!hasPostgresError(error, '42P01', 'league_member_customizations')) throw error
      console.error('Team customization table is missing; apply migration 0006_team_customizations.sql.')
      customizationWarning = 'Team customization storage is unavailable. Apply database migration 0006_team_customizations.sql to enable team editing.'
    }
    customization.teamImagePath ??= currentAppearance.teamImagePath
    return NextResponse.json({
      league,
      members: members.map((member, index) => ({
        ...member,
        teamImagePath: memberCustomizations.find((saved) => saved.memberId === member.id)?.teamImagePath ?? getDefaultLeagueTeamAppearance(index + 1).teamImagePath,
        roster: roster.filter((entry) => entry.memberId === member.id),
        picks: picks.filter((pick) => pick.memberId === member.id),
      })),
      currentMemberId: membership.id,
      currentMemberRole: membership.role,
      formation: membership.formation,
      customization,
      customizationWarning,
      matchups,
      rosterHistory,
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Failed to load league:', error)
    return NextResponse.json({ error: 'Could not load league details.' }, { status: 503 })
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to delete this league.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params

  try {
    const result = await db.transaction(async (tx) => {
      const [league] = await tx.select({ commissionerId: leagues.commissionerId })
        .from(leagues).where(eq(leagues.id, leagueId)).for('update').limit(1)
      if (!league) return 'not-found'
      if (league.commissionerId !== user.id) return 'forbidden'
      await tx.delete(leagues).where(eq(leagues.id, leagueId))
      return 'deleted'
    })
    if (result === 'not-found') return NextResponse.json({ error: 'League not found.' }, { status: 404 })
    if (result === 'forbidden') return NextResponse.json({ error: 'Only the league creator can delete this league.' }, { status: 403 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Failed to delete league:', error)
    return NextResponse.json({ error: 'Could not delete this league.' }, { status: 500 })
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { configured, user } = await getCurrentAuthUser()
  if (!configured) return NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })
  if (!user) return NextResponse.json({ error: 'Sign in to update this league.' }, { status: 401 })
  if (!isLeagueDbConfigured) return NextResponse.json({ error: 'League database is not configured.' }, { status: 503 })
  const { leagueId } = await params

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await request.json()
    if (!parsed || typeof parsed !== 'object') return NextResponse.json({ error: 'Invalid league update.' }, { status: 400 })
    body = parsed as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }
  const updates: {
    formation?: DefensiveFormation
    displayName?: string
    teamName?: string
    primaryColor?: string
    secondaryColor?: string
  } = {}
  let customizationUpdates: Partial<{
    primaryColor: string
    secondaryColor: string
    accentColor: string
    tagline: string | null
    teamImagePath: string | null
    featuredPlayerIds: (string | null)[]
  }> | undefined
  let scoringUpdate: Record<string, number> | undefined
  if (body.formation !== undefined) {
    if (!['3-4', '4-4', '4-3', 'nickel', 'dime', 'tampa-2'].includes(String(body.formation))) return NextResponse.json({ error: 'Choose a supported defensive formation.' }, { status: 400 })
    updates.formation = body.formation as DefensiveFormation
  }
  if (body.teamName !== undefined) {
    if (typeof body.teamName !== 'string' || !body.teamName.trim() || body.teamName.trim().length > 60) return NextResponse.json({ error: 'Team name must be between 1 and 60 characters.' }, { status: 400 })
    updates.teamName = body.teamName.trim()
  }
  if (body.displayName !== undefined) {
    if (typeof body.displayName !== 'string' || !body.displayName.trim() || body.displayName.trim().length > 60) return NextResponse.json({ error: 'Manager name must be between 1 and 60 characters.' }, { status: 400 })
    updates.displayName = body.displayName.trim()
  }
  for (const key of ['primaryColor', 'secondaryColor'] as const) {
    const value = body[key]
    if (value !== undefined) {
      if (typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value)) {
        return NextResponse.json({ error: 'Team colors must be valid six-digit hex colors.' }, { status: 400 })
      }
      updates[key] = value.toLowerCase()
    }
  }
  if (body.customization !== undefined) {
    if (!body.customization || typeof body.customization !== 'object' || Array.isArray(body.customization)) {
      return NextResponse.json({ error: 'Provide valid team customization settings.' }, { status: 400 })
    }
    const values = body.customization as Record<string, unknown>
    customizationUpdates = {}
    for (const key of ['primaryColor', 'secondaryColor', 'accentColor'] as const) {
      if (values[key] !== undefined) {
        if (!isTeamHexColor(values[key])) return NextResponse.json({ error: 'Team colors must be valid six-digit hex colors.' }, { status: 400 })
        customizationUpdates[key] = values[key].toLowerCase()
      }
    }
    if (values.tagline !== undefined) {
      if (values.tagline !== null && (typeof values.tagline !== 'string' || values.tagline.length > TEAM_TAGLINE_MAX_LENGTH)) {
        return NextResponse.json({ error: `Team tagline must be ${TEAM_TAGLINE_MAX_LENGTH} characters or fewer.` }, { status: 400 })
      }
      customizationUpdates.tagline = typeof values.tagline === 'string' ? values.tagline.trim() || null : null
    }
    if (values.teamImagePath !== undefined) {
      const imagePath = values.teamImagePath
      if (imagePath !== null && typeof imagePath !== 'string') {
        return NextResponse.json({ error: 'Choose a valid team image.' }, { status: 400 })
      }
      const isUploadedImagePath = typeof imagePath === 'string' &&
        imagePath.startsWith(`${user.id}/${leagueId}/`) &&
        /^[\w-]+\/[\w-]+\/[\da-f-]+\.(?:jpg|png|webp|gif)$/i.test(imagePath)
      if (imagePath !== null && !isTeamImageLibraryPath(imagePath) && !isUploadedImagePath) {
        return NextResponse.json({ error: 'Choose a valid team image.' }, { status: 400 })
      }
      customizationUpdates.teamImagePath = imagePath
    }
    if (values.featuredPlayerIds !== undefined) {
      if (!isValidFeaturedPlayerSelection(values.featuredPlayerIds)) {
        return NextResponse.json({ error: 'Choose up to three different roster players.' }, { status: 400 })
      }
      customizationUpdates.featuredPlayerIds = values.featuredPlayerIds
    }
    if (!Object.keys(customizationUpdates).length) {
      return NextResponse.json({ error: 'No valid team customization changes were provided.' }, { status: 400 })
    }
  }
  if (body.scoring !== undefined) {
    if (!body.scoring || typeof body.scoring !== 'object' || Array.isArray(body.scoring)) {
      return NextResponse.json({ error: 'Provide valid scoring values.' }, { status: 400 })
    }
    const values = body.scoring as Record<string, unknown>
    const suppliedEnableKeys = Object.keys(values).filter((key) => leagueScoringEnableKeys.includes(key))
    const validScoringKeys = scoringKeys.every((key) =>
      typeof values[key] === 'number' && Number.isFinite(values[key]) && values[key] >= -100 && values[key] <= 100,
    )
    const validEnableKeys = suppliedEnableKeys.length === 0 || (
      suppliedEnableKeys.length === leagueScoringEnableKeys.length &&
      leagueScoringEnableKeys.every((key) => values[key] === 0 || values[key] === 1)
    )
    if (
      Object.keys(values).length !== scoringKeys.length + suppliedEnableKeys.length ||
      Object.keys(values).some((key) => !scoringKeys.includes(key) && !leagueScoringEnableKeys.includes(key)) ||
      !validScoringKeys ||
      !validEnableKeys
    ) {
      return NextResponse.json({ error: 'Include every scoring statistic with values from -100 to 100 and valid category inclusion flags.' }, { status: 400 })
    }
    scoringUpdate = Object.fromEntries(Object.keys(values).map((key) => [key, values[key] as number]))
  }
  if (!Object.keys(updates).length && !scoringUpdate && !customizationUpdates) return NextResponse.json({ error: 'No supported league updates were provided.' }, { status: 400 })

  try {
    const updated = await db.transaction(async (tx) => {
      const [league] = await tx.select({ currentWeek: leagues.currentWeek, scoring: leagues.scoring }).from(leagues).where(eq(leagues.id, leagueId)).for('update').limit(1)
      const [member] = await tx.select().from(leagueMembers).where(and(
        eq(leagueMembers.leagueId, leagueId),
        eq(leagueMembers.userId, user.id),
      )).for('update').limit(1)
      if (!league || !member) return null
      const featuredPlayerIds = customizationUpdates?.featuredPlayerIds
      const selectedPlayerIds = featuredPlayerIds?.filter((id): id is string => Boolean(id))
      if (featuredPlayerIds && selectedPlayerIds?.length) {
        const [existingCustomization] = await tx.select({ featuredPlayerIds: leagueMemberCustomizations.featuredPlayerIds })
          .from(leagueMemberCustomizations)
          .where(eq(leagueMemberCustomizations.memberId, member.id)).limit(1)
        const previouslySelected = new Set((existingCustomization?.featuredPlayerIds ?? []).filter((id): id is string => Boolean(id)))
        if (selectedPlayerIds.length) {
          const rosterPlayers = await tx.select({ playerId: leagueRosterEntries.playerId }).from(leagueRosterEntries).where(and(
            eq(leagueRosterEntries.leagueId, leagueId),
            eq(leagueRosterEntries.memberId, member.id),
            eq(leagueRosterEntries.week, league.currentWeek),
            inArray(leagueRosterEntries.playerId, selectedPlayerIds),
          ))
          const currentRosterIds = new Set(rosterPlayers.map(({ playerId }) => playerId))
          if (!areFeaturedPlayersAvailable(featuredPlayerIds, currentRosterIds, previouslySelected)) {
            throw new Error('Featured players must be selected from your current roster.')
          }
        }
      }
      if (scoringUpdate) {
        if (member.role !== 'commissioner') throw new Error('Only the commissioner can update league scoring.')
        await tx.update(leagues).set({ scoring: { ...league.scoring, ...scoringUpdate }, updatedAt: new Date() }).where(eq(leagues.id, leagueId))
      }
      if (updates.formation) {
        const [finalized] = await tx.select({ id: leagueMatchups.id }).from(leagueMatchups).where(and(
          eq(leagueMatchups.leagueId, leagueId),
          eq(leagueMatchups.week, league.currentWeek),
          eq(leagueMatchups.isFinal, true),
        )).limit(1)
        if (finalized) throw new Error('This week’s lineup is locked after results are finalized.')
        const slots = getStarterSlots(updates.formation as DefensiveFormation)
        const roster = await tx.select().from(leagueRosterEntries).where(and(
          eq(leagueRosterEntries.leagueId, leagueId),
          eq(leagueRosterEntries.memberId, member.id),
          eq(leagueRosterEntries.week, league.currentWeek),
        ))
        const assignments = new Map<string, string | null>()
        const occupied = new Set<string>()
        for (const entry of roster) {
          const slot = entry.slot
          if (slot && slots.includes(slot) && compatibleSlot(entry.player, slot) && !occupied.has(slot)) {
            assignments.set(entry.id, slot)
            occupied.add(slot)
          } else {
            assignments.set(entry.id, null)
          }
        }
        for (const entry of roster) {
          if (assignments.get(entry.id)) continue
          const slot = slots.find((candidate) => !occupied.has(candidate) && compatibleSlot(entry.player, candidate))
          if (slot) {
            assignments.set(entry.id, slot)
            occupied.add(slot)
          }
        }
        for (const entry of roster) {
          await tx.update(leagueRosterEntries).set({ slot: null }).where(eq(leagueRosterEntries.id, entry.id))
        }
        for (const entry of roster) {
          const slot = assignments.get(entry.id)
          if (slot) await tx.update(leagueRosterEntries).set({ slot }).where(eq(leagueRosterEntries.id, entry.id))
        }
      }
      let updatedMember = {
        id: member.id,
        teamName: member.teamName,
        displayName: member.displayName,
        formation: member.formation,
        primaryColor: member.primaryColor,
        secondaryColor: member.secondaryColor,
      }
      if (Object.keys(updates).length) {
        const [saved] = await tx.update(leagueMembers).set(updates).where(eq(leagueMembers.id, member.id))
          .returning({
            id: leagueMembers.id,
            teamName: leagueMembers.teamName,
            displayName: leagueMembers.displayName,
            formation: leagueMembers.formation,
            primaryColor: leagueMembers.primaryColor,
            secondaryColor: leagueMembers.secondaryColor,
          })
        if (!saved) return null
        updatedMember = saved
      }
      if (customizationUpdates) {
        await tx.insert(leagueMemberCustomizations).values({
          memberId: member.id,
          ...customizationUpdates,
        }).onConflictDoUpdate({
          target: leagueMemberCustomizations.memberId,
          set: { ...customizationUpdates, updatedAt: new Date() },
        })
      }
      return updatedMember
    })
    if (!updated) return NextResponse.json({ error: 'You are not a member of this league.' }, { status: 403 })
    return NextResponse.json({ member: updated })
  } catch (error) {
    if (error instanceof Error && error.message === 'Featured players must be selected from your current roster.') {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    if (error instanceof Error && error.message === 'Only the commissioner can update league scoring.') {
      return NextResponse.json({ error: error.message }, { status: 403 })
    }
    if (error instanceof Error && error.message.includes('locked after results')) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    console.error('Failed to update league member settings:', error)
    return NextResponse.json({ error: 'Could not update your team settings.' }, { status: 409 })
  }
}
