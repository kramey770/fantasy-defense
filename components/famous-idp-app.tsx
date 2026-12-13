'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import useSWR, { mutate } from 'swr'
import { createClient } from '@/lib/auth/client'
import { Activity, ArrowLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, BarChart3, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock3, ImagePlus, MessageCircle, Newspaper, Pencil, Palette, Search, Send, Settings2, Shield, Trash2, TrendingUp, Upload, UserRound, Users, X } from 'lucide-react'
import { defensiveStatCatalog } from '@/lib/defensive-stat-catalog'
import { AVAILABLE_PLAYER_STATS, buildLeagueScoringSettings, getEnabledPlayerStatKeys, IDP_SCORING_RULES, type IdpScoringRule } from '@/lib/league/scoring'
import { NFL_TEAMS, getNflTeam } from '@/lib/nfl-teams'
import { applyLeagueAction, compatibleSlot, createInitialLeague, DEFAULT_FORMATION, ROSTER_LIMIT, STARTER_SLOTS, getFormationSlotLabel, getFormationSlots, getNextPickTeam, getStarterSlots, sortFormationSlotsForDisplay } from '@/lib/league/state'
import { calculateIdpPoints } from '@/lib/league/matchups'
import { getCurrentMemberStreak } from '@/lib/league/team-record'
import { buildLeagueAchievements, type LeagueAchievement } from '@/lib/league/achievements'
import type { DefensiveFormation, DefensivePositionGroup, DefensiveStats, LeagueAction, LeagueState, MockTeam, NflMatchupData, NflPlayer, NflTeamMatchup, RosterEntry, WeeklyPlayerStats } from '@/lib/league/types'
import { PlayerPhoto } from '@/components/player-photo'
import MyTeamFormationVisual from '@/components/my-team-formation-visual'
import { ThemePreferenceControl } from '@/components/theme-preference'
import { DEFAULT_TEAM_CUSTOMIZATION, getDefaultLeagueTeamAppearance, getDefaultTeamImagePath, isTeamHexColor, isTeamImageLibraryPath, TEAM_IMAGE_BUCKET, TEAM_IMAGE_PICKER_LIBRARY, TEAM_IMAGE_MAX_BYTES, TEAM_TAGLINE_MAX_LENGTH, type TeamCustomization } from '@/lib/team-customization'
import { formatNumber } from '@/lib/utils'

type View = 'league-home' | 'matchups' | 'team' | 'draft' | 'players' | 'teams' | 'activity' | 'transactions' | 'chat' | 'league-history' | 'league-settings' | 'lm-tools' | 'standings' | 'league-members' | 'league-rosters' | 'message-board' | 'watch-list' | 'draft-trends' | 'projections' | 'player-news' | 'opposing-team'
type LeagueSnapshot = LeagueState & { revision: number }
type LeagueDirectoryResponse = { leagues: { leagueId: string; name: string; season: number; currentWeek: number; draftStatus: string; teamLimit: number; memberId: string; teamName: string; primaryColor: string; secondaryColor: string; role: string }[] }
type PersistedRosterEntry = { memberId: string; playerId: string; slot: string | null; player: NflPlayer }
type PersistedPick = { memberId: string; number: number; round: number; player: NflPlayer }
type ManagedMember = { id: string; displayName: string; teamName: string; primaryColor: string; secondaryColor: string; teamImagePath: string; role: string; formation: DefensiveFormation; wins: number; losses: number; ties: number; pointsFor: number; pointsAgainst: number; roster: PersistedRosterEntry[]; picks: PersistedPick[] }
type TeamSettingsDraft = TeamCustomization & { displayName: string; teamName: string; formation: DefensiveFormation; imageFile: File | null; imagePreviewUrl: string | null }
type TeamCustomizationSection = 'identity' | 'colors' | 'image' | 'featured'
type TeamImageDraft = Pick<TeamSettingsDraft, 'teamImagePath' | 'imageFile'>
type TeamStyle = CSSProperties & {
  '--team-primary': string
  '--team-secondary': string
  '--team-accent': string
  '--team-primary-contrast': string
  '--team-secondary-contrast': string
}
const DEFAULT_TEAM_PRIMARY_COLOR = '#041e42'
const DEFAULT_TEAM_SECONDARY_COLOR = '#869397'
type ManagedLeagueDetails = {
  league: { id: string; name: string; season: number; currentWeek: number; teamLimit: number; rosterLimit: number; draftStatus: 'scheduled' | 'active' | 'complete'; nextDraftAt: string; scoring: Record<string, number> }
  members: ManagedMember[]
  currentMemberId: string
  currentMemberRole: string
  formation: DefensiveFormation
  customization: TeamCustomization
  customizationWarning: string | null
  matchups: { id: string; week: number; homeMemberId: string; awayMemberId: string; homePoints: number; awayPoints: number; isFinal: boolean }[]
  rosterHistory: { week: number; memberId: string; playerId: string; slot: string | null }[]
}
type PlayerResponse = {
  season: number
  statsThrough: string
  statsThroughWeek: number | null
  statsError: string | null
  matchupError: string | null
  matchups: NflMatchupData
  players: NflPlayer[]
  error?: string
  detail?: string
}
type PlayerStatsHistoryResponse = {
  season: number
  week: number | null
  stats: DefensiveStats
  statAvailability: Partial<Record<keyof DefensiveStats, string>>
  weeklyStats: (WeeklyPlayerStats & { gameId?: string | null; gameDate?: string | null })[]
  statsThroughWeek: number | null
  statsError: string | null
  availableSeasons: number[]
  availableWeeks: number[]
}
type LeagueNewsArticle = { id: string; headline: string; description: string; published: string | null; image: string | null; url: string }
type LeagueChatMessage = { id: string; memberId: string; message: string; createdAt: string; displayName: string; teamName: string; primaryColor: string; secondaryColor: string }
type LeagueHomeTeam = { id: string; displayName: string; teamName: string; primaryColor: string; secondaryColor: string; teamImagePath: string | null; wins: number; losses: number; ties: number; pointsFor: number; pointsAgainst: number; roster: RosterEntry[]; isVacant?: boolean }

function addVacantLeagueTeams(teams: LeagueHomeTeam[], teamLimit: number): LeagueHomeTeam[] {
  const vacancies = Math.max(0, teamLimit - teams.length)
  const names = new Set(teams.map((team) => team.teamName.toLowerCase()))
  const openTeams: LeagueHomeTeam[] = []
  let number = teams.length + 1

  while (openTeams.length < vacancies) {
    const teamNumber = number++
    const teamName = `Team ${teamNumber}`
    if (names.has(teamName.toLowerCase())) continue
    const appearance = getDefaultLeagueTeamAppearance(teamNumber)
    openTeams.push({
      id: `open-team-${teamName.replace(/\s+/g, '-').toLowerCase()}`,
      displayName: 'Awaiting manager',
      teamName,
      primaryColor: appearance.primaryColor,
      secondaryColor: appearance.secondaryColor,
      teamImagePath: appearance.teamImagePath,
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      roster: [],
      isVacant: true,
    })
  }

  return [...teams, ...openTeams]
}

function sortLeagueHomeTeams(teams: LeagueHomeTeam[]) {
  return teams.slice().sort((left, right) => {
    if (left.isVacant !== right.isVacant) return left.isVacant ? 1 : -1
    return right.wins - left.wins || right.pointsFor - left.pointsFor || left.teamName.localeCompare(right.teamName)
  })
}
type PlayerSort =
  | 'points' | 'pointsPerGame' | 'matchup' | 'rank' | 'name' | 'team' | 'position'
  | 'injuryStatus' | 'age' | 'weight' | 'number' | 'college' | 'height' | 'group'
  | keyof DefensiveStats
type SortDirection = 'asc' | 'desc'
type ProfileTab = 'overview' | 'game-log' | 'matchup'
type PlayerTableMode = 'core' | 'all'
type LeagueSettingsSection = 'general' | 'roster' | 'scoring' | 'commissioner'

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? result.detail ?? 'Unable to load data')
  return result as T
}

const STAT_LABELS: { key: keyof DefensiveStats; label: string; short: string }[] = [
  { key: 'games', label: 'Games played', short: 'GP' }, { key: 'soloTackles', label: 'Solo tackles', short: 'SOLO' },
  { key: 'assistedTackles', label: 'Assisted tackles', short: 'AST' }, { key: 'tackles', label: 'Total tackles', short: 'TKL' },
  { key: 'defensiveSnaps', label: 'Defensive snaps', short: 'SNAPS' },
  { key: 'sacks', label: 'Sacks', short: 'SACK' }, { key: 'sackYards', label: 'Sack yards', short: 'SCK YDS' },
  { key: 'tacklesForLoss', label: 'Tackles for loss', short: 'TFL' }, { key: 'tacklesForLossYards', label: 'Tackle for loss yards', short: 'TFL YDS' },
  { key: 'missedTackles', label: 'Missed tackles', short: 'MTKL' }, { key: 'quarterbackHits', label: 'Quarterback hits', short: 'QB HIT' },
  { key: 'quarterbackHurries', label: 'Quarterback hurries', short: 'QB HURRY' }, { key: 'quarterbackKnockdowns', label: 'Quarterback knockdowns', short: 'QB KD' },
  { key: 'battedPasses', label: 'Batted passes', short: 'BAT' }, { key: 'interceptions', label: 'Interceptions', short: 'INT' },
  { key: 'interceptionYards', label: 'Interception return yards', short: 'INT YDS' },
  { key: 'interceptionReturnTouchdowns', label: 'Interception return touchdowns', short: 'INT TD' },
  { key: 'interceptionReturns', label: 'Interception returns', short: 'INT RET' },
  { key: 'passesDefended', label: 'Passes defended', short: 'PD' }, { key: 'defensiveTargets', label: 'Defensive targets', short: 'TGT' },
  { key: 'defensiveCompletionsAllowed', label: 'Defensive completions allowed', short: 'COMP ALW' }, { key: 'forcedFumbles', label: 'Forced fumbles', short: 'FF' },
  { key: 'fumblesRecovered', label: 'Fumble recoveries', short: 'FR' }, { key: 'fumbleRecoveryYards', label: 'Fumble recovery yards', short: 'FR YDS' },
  { key: 'safeties', label: 'Safeties', short: 'SFTY' }, { key: 'defensiveTouchdowns', label: 'Defensive touchdowns', short: 'TD' },
  { key: 'specialTeamsTackles', label: 'Special teams tackles', short: 'ST TKL' },
  { key: 'specialTeamsAssistedTackles', label: 'Special teams assisted tackles', short: 'ST AST' },
  { key: 'blockedKicksPunts', label: 'Blocked kicks/punts', short: 'BLK' },
  { key: 'specialTeamsForcedFumbles', label: 'Special teams forced fumbles', short: 'ST FF' },
  { key: 'specialTeamsFumbleRecoveries', label: 'Special teams fumble recoveries', short: 'ST FR' },
  { key: 'blitzes', label: 'Blitzes', short: 'BLITZ' },
]

const PROFILE_POSITION_PRIORITIES: Record<string, (keyof DefensiveStats)[]> = {
  DT: ['tackles', 'tacklesForLoss', 'sacks', 'quarterbackHits', 'soloTackles', 'assistedTackles'],
  NT: ['tackles', 'tacklesForLoss', 'sacks', 'quarterbackHits', 'soloTackles', 'assistedTackles'],
  DE: ['sacks', 'quarterbackHits', 'tacklesForLoss', 'tackles', 'soloTackles', 'assistedTackles'],
  EDGE: ['sacks', 'quarterbackHits', 'tacklesForLoss', 'tackles', 'soloTackles', 'assistedTackles'],
  DL: ['tackles', 'sacks', 'tacklesForLoss', 'quarterbackHits', 'soloTackles', 'assistedTackles'],
  LB: ['tackles', 'soloTackles', 'assistedTackles', 'tacklesForLoss', 'sacks', 'interceptions', 'passesDefended'],
  ILB: ['tackles', 'soloTackles', 'assistedTackles', 'tacklesForLoss', 'interceptions', 'passesDefended'],
  MLB: ['tackles', 'soloTackles', 'assistedTackles', 'tacklesForLoss', 'interceptions', 'passesDefended'],
  OLB: ['tackles', 'sacks', 'quarterbackHits', 'tacklesForLoss', 'passesDefended', 'interceptions'],
  CB: ['passesDefended', 'interceptions', 'defensiveTargets', 'defensiveCompletionsAllowed', 'tackles', 'soloTackles'],
  S: ['tackles', 'interceptions', 'passesDefended', 'soloTackles', 'assistedTackles', 'forcedFumbles'],
  FS: ['interceptions', 'passesDefended', 'tackles', 'soloTackles', 'assistedTackles', 'forcedFumbles'],
  SS: ['tackles', 'interceptions', 'passesDefended', 'soloTackles', 'assistedTackles', 'forcedFumbles'],
}

function profileStatLabels(position: string) {
  const priority = PROFILE_POSITION_PRIORITIES[position] ?? PROFILE_POSITION_PRIORITIES.LB
  const orderedKeys = [...priority, ...STAT_LABELS.map(({ key }) => key)]
  return [...new Set(orderedKeys)]
    .filter((key) => key !== 'games')
    .flatMap((key) => {
      const label = STAT_LABELS.find((item) => item.key === key)
      return label ? [label] : []
    })
}

function formatGameDate(value: string | null | undefined) {
  if (!value) return '—'
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return '—'
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, day)))
}

const PLAYER_TABLE_STATS = STAT_LABELS.filter(({ key }) => key !== 'games').map(({ key, short }) => ({
  key,
  short,
  points: IDP_SCORING_RULES.find((rule) => rule.key === key)?.points,
}))
const PLAYER_SORTS: PlayerSort[] = [
  'pointsPerGame', 'points', 'matchup', 'rank', 'name', 'team', 'position', 'injuryStatus',
  'number', 'age', 'weight', 'college', 'height', 'group', ...STAT_LABELS.map(({ key }) => key),
]

function isPlayerSort(value: string): value is PlayerSort {
  return PLAYER_SORTS.some((option) => option === value)
}

function defaultSortDirection(sortBy: PlayerSort): SortDirection {
  return ['name', 'team', 'position', 'injuryStatus', 'college', 'height', 'rank', 'group'].includes(sortBy) ? 'asc' : 'desc'
}

function points(stats: DefensiveStats) {
  return calculateIdpPoints(stats)
}

function teamScore(roster: RosterEntry[]) { return roster.reduce((sum, entry) => sum + points(entry.player.stats), 0) }

function teamColorStyle(primaryColor?: string, secondaryColor?: string, accentColor?: string): TeamStyle {
  const primary = /^#[\da-f]{6}$/i.test(primaryColor ?? '') ? primaryColor ?? DEFAULT_TEAM_PRIMARY_COLOR : DEFAULT_TEAM_PRIMARY_COLOR
  const secondary = /^#[\da-f]{6}$/i.test(secondaryColor ?? '') ? secondaryColor ?? DEFAULT_TEAM_SECONDARY_COLOR : DEFAULT_TEAM_SECONDARY_COLOR
  const accent = /^#[\da-f]{6}$/i.test(accentColor ?? '') ? accentColor ?? DEFAULT_TEAM_CUSTOMIZATION.accentColor : DEFAULT_TEAM_CUSTOMIZATION.accentColor
  const contrast = (color: string) => {
    const channels = [1, 3, 5].map((index) => Number.parseInt(color.slice(index, index + 2), 16) / 255)
    const luminance = channels
      .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
      .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
    return luminance > 0.179 ? '#10213b' : '#ffffff'
  }
  return {
    '--team-primary': primary,
    '--team-secondary': secondary,
    '--team-accent': accent,
    '--team-primary-contrast': contrast(primary),
    '--team-secondary-contrast': contrast(secondary),
  }
}

const TEAM_COLOR_PRESETS = [
  { name: 'Navy & Silver', colors: ['#041e42', '#869397', '#7f9695'] },
  { name: 'Royal & Silver', colors: ['#003594', '#869397', '#041e42'] },
  { name: 'Navy & Royal', colors: ['#041e42', '#003594', '#869397'] },
] as const

function getTeamImageUrl(path: string | null) {
  if (!path) return '/team-helmet.svg'
  if (path === '/team-helmet.svg') return path
  if (isTeamImageLibraryPath(path)) return path
  return createClient().storage.from(TEAM_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl
}

function FaceOfTeamShowcase({ playerIds, roster, onOpen }: { playerIds: (string | null)[]; roster: RosterEntry[]; onOpen: (player: NflPlayer) => void }) {
  const slots = [0, 1, 2].map((index) => ({ index, id: playerIds[index] ?? null }))
  const renderPlayerCard = ({ index, id }: typeof slots[number]) => {
    const player = id ? roster.find((entry) => entry.player.id === id)?.player : undefined
    return <article className={`featured-player-card ${index === 0 ? 'featured-player-primary' : 'featured-player-secondary'}`} key={index}>
      <span className="featured-player-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
      {player ? <button type="button" className="featured-player-profile" aria-label={`View featured player ${index + 1}: ${player.name}`} onClick={() => onOpen(player)}>
        <PlayerPhoto player={player} large variant="no-background" />
        <span><strong>{player.name}</strong><small>{player.position} · {player.team}</small></span>
      </button> : <div className="featured-player-empty">
        <UserRound size={18} aria-hidden="true" />
        <span>{id ? 'Roster unavailable' : `Spotlight ${index + 1}`}</span>
      </div>}
    </article>
  }
  return <section className="face-of-team-panel" aria-label="Featured players">
    <span className="eyebrow">TOP PLAYER SPOTLIGHTS · EDIT TEAM TO CHOOSE</span>
    <div className="featured-player-showcase">{slots.map(renderPlayerCard)}</div>
  </section>
}

function TeamNameTag({ name, primaryColor, secondaryColor, imagePath }: { name: string; primaryColor?: string; secondaryColor?: string; imagePath?: string | null }) {
  return <span className="team-name-tag" style={teamColorStyle(primaryColor, secondaryColor)}><img className="team-name-helmet" src={getTeamImageUrl(imagePath ?? getDefaultTeamImagePath(name))} alt="" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} />{name}</span>
}

function getPlayerMatchup(player: NflPlayer, matchups?: NflMatchupData): NflTeamMatchup | undefined {
  const team = getNflTeam(player.team)?.abbreviation ?? player.team
  return matchups?.teams[team]
}

function sortPlayers(
  players: NflPlayer[],
  sortBy: PlayerSort,
  matchups?: NflMatchupData,
  positionRanks?: Map<string, { rank: number; total: number }>,
  direction: SortDirection = defaultSortDirection(sortBy),
) {
  return players.slice().sort((a, b) => {
    const getValue = (player: NflPlayer): string | number | null => {
      if (sortBy === 'name') return player.name
      if (sortBy === 'team') return getNflTeam(player.team)?.name ?? player.team
      if (sortBy === 'position') return player.position
      if (sortBy === 'group') return player.group
      if (sortBy === 'injuryStatus') return player.injuryStatus
      if (sortBy === 'college') return player.college
      if (sortBy === 'number') return player.number
      if (sortBy === 'age') return player.age
      if (sortBy === 'weight') return player.weight
      if (sortBy === 'height') {
        const height = Number(player.height)
        return Number.isInteger(height) && height > 0 ? height : null
      }
      if (sortBy === 'rank') return positionRanks?.get(player.id)?.rank ?? null
      if (sortBy === 'points') return points(player.stats)
      if (sortBy === 'pointsPerGame') return player.stats.games ? points(player.stats) / player.stats.games : null
      if (sortBy === 'matchup') return getPlayerMatchup(player, matchups)?.pointsAllowed[player.group]?.pointsAllowedPerGame ?? null
      const stat = STAT_LABELS.find(({ key }) => key === sortBy)
      return stat ? player.stats[stat.key] : null
    }
    const aValue = getValue(a)
    const bValue = getValue(b)
    if (aValue === null && bValue !== null) return 1
    if (aValue !== null && bValue === null) return -1
    let comparison = 0
    if (typeof aValue === 'string' && typeof bValue === 'string') comparison = aValue.localeCompare(bValue)
    else if (typeof aValue === 'number' && typeof bValue === 'number') comparison = aValue - bValue
    if (comparison) return direction === 'asc' ? comparison : -comparison
    return a.name.localeCompare(b.name)
  })
}

function displayHeight(height: string | null) {
  const inches = Number(height)
  return Number.isInteger(inches) && inches > 0 ? `${Math.floor(inches / 12)}' ${inches % 12}”` : height || '—'
}

function TeamLogo({ team, large = false }: { team: string; large?: boolean }) {
  const info = getNflTeam(team)
  return <span className={`team-logo-box ${large ? 'team-logo-large' : ''}`} aria-label={info?.name ?? team}>
    {info ? <img src={info.logo} alt={`${info.name} logo`} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none' }} /> : <Shield size={large ? 30 : 18} aria-hidden="true" />}
  </span>
}

function PlayerButton({ player, onOpen }: { player: NflPlayer; onOpen: (player: NflPlayer) => void }) {
  return <button className="player-name-button" onClick={() => onOpen(player)}>{player.name}</button>
}

function PlayerProfile({ player, positionRank, matchup, matchupError, statsError, season, statsThrough, onClose }: { player: NflPlayer; positionRank: { rank: number; total: number } | null; matchup?: NflTeamMatchup; matchupError: string | null; statsError: string | null; season: number; statsThrough: string; onClose: () => void }) {
  const [tab, setTab] = useState<ProfileTab>('overview')
  const [selectedSeason, setSelectedSeason] = useState(season)
  const [selectedWeek, setSelectedWeek] = useState('all')
  useEffect(() => {
    setSelectedSeason(season)
    setSelectedWeek('all')
  }, [player.id, season])
  const historyUrl = `/api/players/${encodeURIComponent(player.id)}/stats?season=${selectedSeason}${selectedWeek === 'all' ? '' : `&week=${selectedWeek}`}`
  const { data: history, error: historyError, isLoading: historyLoading } = useSWR<PlayerStatsHistoryResponse>(historyUrl, fetchJson, { revalidateOnFocus: false, dedupingInterval: 300000 })
  const expectedWeek = selectedWeek === 'all' ? null : Number(selectedWeek)
  const selectedHistory = history?.season === selectedSeason && history.week === expectedWeek ? history : null
  const selectedStats = selectedHistory?.stats ?? (selectedSeason === season ? player.stats : null)
  const team = getNflTeam(player.team)
  const stats = selectedStats ?? player.stats
  const perGame = (value: number) => selectedStats?.games ? formatNumber(value / selectedStats.games) : '—'
  const rating = matchup?.pointsAllowed[player.group]
  const profileStats = profileStatLabels(player.position)
  const weeks = selectedHistory?.weeklyStats ?? (selectedSeason === season ? player.weeklyStats ?? [] : [])
  const weekOptions = Array.from({ length: 18 }, (_, index) => index + 1)
  const seasonOptions = [...new Set([season, season - 1, ...(history?.availableSeasons ?? [])])]
    .filter((availableSeason) => availableSeason <= season)
    .sort((left, right) => right - left)
  const isStatAvailable = (key: keyof DefensiveStats) => {
    if (key === 'games') return true
    const availability = selectedHistory?.statAvailability[key]
      ?? IDP_SCORING_RULES.find((rule) => rule.key === key)?.availability
      ?? 'UNAVAILABLE'
    return availability === 'AVAILABLE'
  }
  const gameLogStats = profileStats.filter(({ key }) => key !== 'games')
  const logGridColumns = `minmax(66px,.9fr) 42px minmax(52px,.7fr) repeat(${gameLogStats.length},minmax(54px,.62fr)) minmax(70px,.8fr)`
  return <section className="profile-page" role="dialog" aria-modal="true" aria-labelledby="profile-title">
    <div className="profile-toolbar"><button className="icon-control" onClick={onClose} aria-label="Close player profile"><ArrowLeft size={19} /></button><span>PLAYER PROFILE</span><button className="icon-control" onClick={onClose} aria-label="Close profile"><X size={19} /></button></div>
    <div className="profile-hero"><div className="profile-player-art"><PlayerPhoto player={player} large variant="no-background" /><TeamLogo team={player.team} large /></div><div className="profile-identity"><span className="eyebrow">{team?.name ?? player.team} · {player.position}</span><h1 id="profile-title">{player.name}</h1><p>{selectedSeason} regular season · defensive statistics</p><div className="profile-tags"><span>{player.position}</span><span>#{player.number ?? '—'}</span><span>{player.injuryStatus}</span></div></div></div>
    <dl className="profile-bio-strip"><div><dt>Team</dt><dd>{team?.name ?? player.team}</dd></div><div><dt>Position</dt><dd>{player.position} · {player.group}</dd></div><div><dt>Number</dt><dd>{player.number ? `#${player.number}` : '—'}</dd></div><div><dt>Height</dt><dd>{displayHeight(player.height)}</dd></div><div><dt>Weight</dt><dd>{player.weight ? `${formatNumber(player.weight)} lb` : '—'}</dd></div><div><dt>Age</dt><dd>{player.age ?? '—'}</dd></div><div><dt>College</dt><dd>{player.college ?? '—'}</dd></div><div><dt>Season IDP rank</dt><dd>{positionRank ? `#${positionRank.rank} of ${positionRank.total}` : '—'}</dd></div></dl>
    <div className="profile-history-controls"><label><span>SEASON</span><select value={selectedSeason} onChange={(event) => { setSelectedSeason(Number(event.target.value)); setSelectedWeek('all') }}>{seasonOptions.map((availableSeason) => <option key={availableSeason} value={availableSeason}>{availableSeason}</option>)}</select></label><span>{historyLoading ? 'Loading stats' : selectedHistory?.statsThroughWeek ? `Through week ${selectedHistory.statsThroughWeek}` : selectedStats ? statsThrough : 'No verified stats yet'}</span></div>
    {historyError && <p className="matchup-data-warning profile-history-warning" role="status">{historyError.message}</p>}
    <div className="profile-tabs" role="tablist" aria-label="Player profile sections">
      {([['overview', 'Overview'], ['game-log', 'Game log'], ['matchup', 'Next matchup']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'profile-tab-active' : ''} onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {tab === 'overview' && <section className="panel profile-stat-panel"><div className="section-heading"><div><span className="eyebrow">SEASON TOTALS</span><h2>Defensive stat line</h2></div><span className="data-pill">{selectedStats?.games ? `${selectedStats.games} GP · ${formatNumber(points(selectedStats))} PTS` : selectedStats ? 'No game lines' : '—'}</span></div><div className="plain-stat-table"><div className="plain-stat-header"><span>STATISTIC</span><span>SEASON</span><span>PER GAME</span></div>{profileStats.map(({ key, label }) => {
      const available = isStatAvailable(key)
      const hasSeasonLine = Boolean(selectedStats?.games)
      return <div className={`plain-stat-row ${available && hasSeasonLine ? '' : 'profile-stat-unavailable'}`} key={key}><span>{label}</span><strong>{available && hasSeasonLine ? formatNumber(stats[key]) : '—'}</strong><span>{available && hasSeasonLine ? perGame(stats[key]) : '—'}</span></div>
    })}</div></section>}
    {tab === 'game-log' && <section className="panel profile-log-panel"><div className="section-heading"><div><span className="eyebrow">WEEKLY PRODUCTION</span><h2>Regular-season game log</h2></div><label className="profile-week-filter"><span>WEEK</span><select value={selectedWeek} onChange={(event) => setSelectedWeek(event.target.value)}><option value="all">All weeks</option>{weekOptions.map((availableWeek) => <option key={availableWeek} value={availableWeek}>Week {availableWeek}</option>)}</select></label></div><span className="data-pill">{weeks.length} GAMES</span>{weeks.length ? <div className="profile-log-scroll"><div className="profile-log-table" style={{ minWidth: `${250 + gameLogStats.length * 58}px` }}><div className="profile-log-header" style={{ gridTemplateColumns: logGridColumns }}><span>DATE</span><span>WEEK</span><span>OPP</span>{gameLogStats.map(({ key, short }) => <span key={key}>{short}</span>)}<span>IDP PTS</span></div>{weeks.map((game) => <div className="profile-log-row" key={game.gameId ?? `${game.week}-${game.opponent ?? 'game'}`} style={{ gridTemplateColumns: logGridColumns }}><span>{formatGameDate(game.gameDate)}</span><strong>W{game.week}</strong><span>{game.opponent ?? '—'}</span>{gameLogStats.map(({ key }) => <span className={isStatAvailable(key) ? '' : 'profile-stat-value-unavailable'} key={key}>{isStatAvailable(key) ? formatNumber(game.stats[key]) : '—'}</span>)}<strong>{formatNumber(points(game.stats))}</strong></div>)}</div></div> : <p className="empty-copy">{selectedWeek === 'all' ? 'No regular-season game lines are available for this player yet.' : `No player game line is available for week ${selectedWeek}.`}</p>}{selectedHistory?.statsError && <p className="matchup-data-warning">{selectedHistory.statsError}</p>}</section>}
    {tab === 'matchup' && <section className="panel profile-matchup-panel"><span className="eyebrow">UPCOMING NFL MATCHUP · WEEK {matchup?.week ?? '—'}</span>{matchupError ? <p className="empty-copy">{matchupError}</p> : matchup?.isBye ? <div className="profile-bye-state"><h2>Bye week</h2><p>{team?.name ?? player.team} is not scheduled to play in NFL week {matchup.week}.</p></div> : matchup?.opponent ? <><div className="profile-matchup-opponent"><TeamLogo team={matchup.opponent} large /><div><span>{matchup.home ? 'HOME VS' : 'AWAY AT'}</span><h2>{getNflTeam(matchup.opponent)?.name ?? matchup.opponent}</h2><small>{player.group} matchup</small></div></div>{rating?.pointsAllowedPerGame === null || !rating ? <p className="empty-copy">{statsError ?? 'Not enough completed games to rank this matchup yet.'}</p> : <div className="profile-matchup-rating"><div><strong>{formatNumber(rating.pointsAllowedPerGame)}</strong><span>IDP points allowed / game</span></div><div><strong>#{rating.rank} <small>/ {rating.rankedTeams}</small></strong><span>Ranked from toughest to easiest</span></div><div><strong>{rating.games}</strong><span>Opponent games in sample</span></div></div>}</> : <p className="empty-copy">{matchupError ?? 'The upcoming NFL schedule is not available yet.'}</p>}</section>}
    <p className="data-source-note">Player bio, weekly statistics, and NFL schedules: SportsDataIO. Matchup ranks are based on completed regular-season games and IDP points allowed to the player’s position group (rank 1 = fewest allowed, toughest matchup). Stats through {statsThrough}. Statistics depend on your SportsDataIO subscription.</p>
  </section>
}

function PlayerMatchupCell({ player, matchup }: { player: NflPlayer; matchup?: NflTeamMatchup }) {
  const rating = matchup?.pointsAllowed[player.group]
  if (!matchup) return <div className="player-matchup-cell"><span className="matchup-unavailable">NOT AVAILABLE</span></div>
  if (matchup.isBye) return <div className="player-matchup-cell"><span className="bye-chip">BYE · W{matchup.week}</span></div>
  if (!matchup.opponent) return <div className="player-matchup-cell"><span className="matchup-unavailable">NOT SCHEDULED</span></div>
  return <div className="player-matchup-cell"><span className="player-next-opponent"><TeamLogo team={matchup.opponent} />{matchup.home ? 'vs' : '@'} {getNflTeam(matchup.opponent)?.abbreviation ?? matchup.opponent}</span><small>{rating?.rank ? `#${rating.rank}/${rating.rankedTeams} tough · ` : ''}{rating?.pointsAllowedPerGame !== null && rating ? `${formatNumber(rating.pointsAllowedPerGame)} FPA/G` : 'FPA not ranked'}{rating?.games ? ` · ${rating.games} GP` : ''}</small></div>
}

function PlayerSortSelect({ value, onChange }: { value: PlayerSort; onChange: (value: PlayerSort) => void }) {
  const options: { value: PlayerSort; label: string }[] = [
    { value: 'pointsPerGame', label: 'IDP points / game' },
    { value: 'points', label: 'Season IDP points' },
    { value: 'matchup', label: 'Matchup points allowed' },
    { value: 'rank', label: 'Position rank' },
    { value: 'name', label: 'Player name' },
    { value: 'team', label: 'NFL team' },
    { value: 'position', label: 'Position' },
    { value: 'injuryStatus', label: 'Injury status' },
    { value: 'number', label: 'Jersey number' },
    { value: 'age', label: 'Age' },
    { value: 'weight', label: 'Weight' },
    { value: 'college', label: 'College' },
    { value: 'height', label: 'Height' },
    { value: 'group', label: 'Position group' },
    ...STAT_LABELS.map(({ key, label }) => ({ value: key, label })),
  ]
  return <label className="filter-select sort-select"><span className="sr-only">Sort defenders</span><select value={value} onChange={(event) => { if (isPlayerSort(event.target.value)) onChange(event.target.value) }}>
    {options.map(({ value: option, label }) => <option key={option} value={option}>{label}</option>)}
  </select><ChevronDown size={14} /></label>
}

type PlayerListRowStyle = CSSProperties & { '--player-stat-count': number }
type PlayerTableStat = { key: keyof DefensiveStats; short: string }

function PlayerStatTable({ players, onOpen, onDraft, draftedIds, showDraftButton = false, getMatchup, positionRanks, displayStats = AVAILABLE_PLAYER_STATS, sortBy, sortDirection, onSort, directoryMode }: { players: NflPlayer[]; onOpen: (player: NflPlayer) => void; onDraft?: (player: NflPlayer) => void; draftedIds: Set<string>; showDraftButton?: boolean; getMatchup: (player: NflPlayer) => NflTeamMatchup | undefined; positionRanks: Map<string, { rank: number; total: number }>; displayStats?: readonly PlayerTableStat[]; sortBy?: PlayerSort; sortDirection?: SortDirection; onSort?: (sortBy: PlayerSort) => void; directoryMode?: 'core' | 'all' }) {
  const rowStyle: PlayerListRowStyle = { '--player-stat-count': displayStats.length }
  const heading = (label: string, key: PlayerSort) => <span key={key}><button type="button" className={`player-sort-heading ${sortBy === key ? 'player-sort-heading-active' : ''}`} aria-label={`Sort by ${label}${sortBy === key ? `, currently ${sortDirection === 'asc' ? 'ascending' : 'descending'}` : ''}`} onClick={() => onSort?.(key)} disabled={!onSort}>{label}{sortBy === key && <span aria-hidden="true">{sortDirection === 'asc' ? ' ↑' : ' ↓'}</span>}</button></span>
  if (directoryMode) {
    const directoryHeading = <div className={`player-list-heading player-directory-heading ${directoryMode === 'all' ? 'player-directory-all' : ''}`} style={rowStyle}>
      {heading('Player', 'name')}
      {heading('Pos', 'position')}
      {heading('Team', 'team')}
      {heading('Status', 'injuryStatus')}
      {heading('GP', 'games')}
      {displayStats.map(({ key, short }) => heading(short, key))}
      {heading('FPTS', 'points')}
      {heading('PPG', 'pointsPerGame')}
      {heading('Rank', 'rank')}
      {heading('Matchup', 'matchup')}
    </div>
    return <div className="player-list-wrap" tabIndex={0} aria-label={directoryMode === 'all' ? 'All player statistics. Scroll horizontally to view more columns.' : 'Core player statistics. Scroll horizontally to view more columns.'}>
      {directoryHeading}
      {players.map((player) => {
        const rank = positionRanks.get(player.id)
        return <div className={`player-list-row player-directory-row ${directoryMode === 'all' ? 'player-directory-all' : ''}`} key={player.id} style={rowStyle}>
          <div className="player-cell"><PlayerPhoto player={player} /><span><PlayerButton player={player} onOpen={onOpen} /><small>{player.position} · {player.group}</small></span></div>
          <span className="player-pos-chip">{player.position}</span>
          <div className="team-cell"><TeamLogo team={player.team} /><span>{getNflTeam(player.team)?.abbreviation ?? player.team}</span></div>
          <span className="player-status-value">{player.injuryStatus}</span>
          <span>{player.stats.games ? formatNumber(player.stats.games) : '—'}</span>
          {displayStats.map(({ key }) => <span key={key}>{formatNumber(player.stats[key])}</span>)}
          <strong className="points-value">{formatNumber(points(player.stats))}</strong>
          <span>{player.stats.games ? formatNumber(points(player.stats) / player.stats.games) : '—'}</span>
          <strong className="player-rank-value">{rank ? `#${rank.rank}/${rank.total}` : '—'}</strong>
          <PlayerMatchupCell player={player} matchup={getMatchup(player)} />
        </div>
      })}
    </div>
  }
  return <div className="player-list-wrap"><div className={`player-list-heading ${showDraftButton ? 'has-pick-column' : ''}`} style={rowStyle}>{heading('PLAYER', 'name')}{heading('TEAM', 'team')}{heading('POS', 'position')}{heading('RANK', 'rank')}{heading('NEXT MATCHUP', 'matchup')}{heading('GP', 'games')}{displayStats.map(({ key, short }) => heading(short, key))}{heading('PTS/G', 'pointsPerGame')}{heading('SEASON PTS', 'points')}{showDraftButton && <span>PICK</span>}</div>
    {players.map((player) => { const rank = positionRanks.get(player.id); return <div className={`player-list-row ${showDraftButton ? 'has-pick-column' : ''}`} key={player.id} style={rowStyle}><div className="player-cell"><PlayerPhoto player={player} /><span><PlayerButton player={player} onOpen={onOpen} /><small>{player.position} · {player.injuryStatus}</small></span></div><div className="team-cell"><TeamLogo team={player.team} /><span>{getNflTeam(player.team)?.abbreviation ?? player.team}</span></div><span className="player-pos-chip">{player.position}</span><strong className="player-rank-value">{rank ? `#${rank.rank}/${rank.total}` : '—'}</strong><PlayerMatchupCell player={player} matchup={getMatchup(player)} /><span>{player.stats.games ? formatNumber(player.stats.games) : '—'}</span>{displayStats.map(({ key }) => <span key={key}>{formatNumber(player.stats[key])}</span>)}<span>{player.stats.games ? formatNumber(points(player.stats) / player.stats.games) : '—'}</span><strong className="points-value">{formatNumber(points(player.stats))}</strong>{showDraftButton && <span>{draftedIds.has(player.id) ? <span className="picked-label">PICKED</span> : <button className="pick-button" onClick={() => onDraft?.(player)}>Draft</button>}</span>}</div> })}
  </div>
}

function StatPills({ player, displayStats }: { player: NflPlayer; displayStats: readonly IdpScoringRule[] }) {
  return <div className="stat-pills">{displayStats.map(({ key, short, points: defaultPoints }) => <span key={key}><b>{formatNumber(player.stats[key])}</b> {short} · {formatNumber(defaultPoints)}</span>)}<span><b>{formatNumber(points(player.stats))}</b> IDP PTS</span></div>
}

function RosterEntryCard({ entry, teamId, onOpen, onMove, onRelease, matchup, matchupError, statsError, displayStats = AVAILABLE_PLAYER_STATS, starterSlots = STARTER_SLOTS }: { entry: RosterEntry; teamId: string; onOpen: (player: NflPlayer) => void; onMove?: (entry: RosterEntry, slot: string | null) => void; onRelease?: (entry: RosterEntry) => void; matchup?: NflTeamMatchup; matchupError: string | null; statsError: string | null; displayStats?: readonly IdpScoringRule[]; starterSlots?: string[] }) {
  const rating = matchup?.pointsAllowed[entry.player.group]
  return <article className="roster-player-card"><PlayerPhoto player={entry.player} /><div className="roster-entry-main"><PlayerButton player={entry.player} onOpen={onOpen} /><span>{getNflTeam(entry.player.team)?.name ?? entry.player.team} · {entry.player.position}</span><StatPills player={entry.player} displayStats={displayStats} /><div className="roster-matchup-line">{matchup?.isBye ? <span className="bye-chip">W{matchup.week} BYE</span> : matchup?.opponent ? <><TeamLogo team={matchup.opponent} /> <span>W{matchup.week} {matchup.home ? 'vs' : '@'} {getNflTeam(matchup.opponent)?.abbreviation ?? matchup.opponent}</span>{rating?.rank && <strong>#{rating.rank}/{rating.rankedTeams} tough</strong>}{rating?.pointsAllowedPerGame !== null && rating ? <span>{formatNumber(rating.pointsAllowedPerGame)} FPA/G · {rating.games} GP</span> : <span className="matchup-unavailable">{statsError ? 'FPA ranking unavailable' : 'FPA sample pending'}</span>}</> : <span className="matchup-unavailable">{matchupError ?? 'Upcoming matchup unavailable'}</span>}</div></div>{teamId === 'you' && <div className="roster-entry-actions">{onMove && <label className="sr-only" htmlFor={`slot-${entry.player.id}`}>Roster slot for {entry.player.name}</label>}{onMove && <select id={`slot-${entry.player.id}`} value={entry.slot ?? ''} onChange={(event) => onMove(entry, event.target.value || null)}><option value="">Bench</option>{starterSlots.filter((slot) => compatibleSlot(entry.player, slot)).map((slot) => <option key={slot} value={slot}>{getFormationSlotLabel(slot)}</option>)}</select>}{onRelease && <button className="subtle-button" onClick={() => onRelease(entry)}>Drop</button>}</div>}</article>
}

function NextWeekMatchups({ entries, week, getMatchup, matchupError, statsError, isLoading, onOpen }: { entries: RosterEntry[]; week: number | null; getMatchup: (player: NflPlayer) => NflTeamMatchup | undefined; matchupError: string | null; statsError: string | null; isLoading: boolean; onOpen: (player: NflPlayer) => void }) {
  return <section className="panel next-week-panel"><div className="section-heading"><div><span className="eyebrow">UPCOMING NFL SLATE</span><h2>{week ? `Week ${week} matchups` : 'Matchups unavailable'}</h2></div><span className="data-pill">RANK 1 = TOUGHEST</span></div>{isLoading && <LoadingState label="Loading next-week NFL schedule and IDP rankings…" />}{!isLoading && matchupError && <p className="empty-copy">{matchupError}</p>}{!isLoading && statsError && <p className="matchup-data-warning">FPA rankings unavailable: {statsError}</p>}{!isLoading && !matchupError && !entries.length && <p className="empty-copy">Draft defenders to see their upcoming NFL opponents here.</p>}{!isLoading && !matchupError && entries.length > 0 && <div className="next-week-list">{entries.map((entry) => {
    const player = entry.player
    const matchup = getMatchup(player)
    const rating = matchup?.pointsAllowed[player.group]
    return <div className="next-week-row" key={player.id}><span className="next-week-slot">{entry.slot ? getFormationSlotLabel(entry.slot) : 'BENCH'}</span><div className="next-week-player"><PlayerPhoto player={player} /><span><PlayerButton player={player} onOpen={onOpen} /><small>{player.position} · {getNflTeam(player.team)?.abbreviation ?? player.team}</small></span></div><div className="next-week-opponent">{matchup?.isBye ? <span className="bye-chip">BYE · WEEK {matchup.week}</span> : matchup?.opponent ? <><TeamLogo team={matchup.opponent} /><span>{matchup.home ? 'vs' : '@'} {getNflTeam(matchup.opponent)?.abbreviation ?? matchup.opponent}</span></> : <span className="matchup-unavailable">{matchupError ?? 'No schedule'}</span>}</div><div className="next-week-rating">{rating?.pointsAllowedPerGame !== null && rating ? <><strong>{formatNumber(rating.pointsAllowedPerGame)} FPA/G</strong><span>#{rating.rank}/{rating.rankedTeams} toughest · {rating.games} GP</span></> : matchup?.isBye ? <span>Rest week</span> : <span>{statsError ? 'FPA ranking unavailable' : 'Rank unavailable'}</span>}</div></div>
  })}</div>}<p className="matchup-source-note">Points allowed to opposing {entries.length ? 'DL, LB, and DB players by position group' : 'players'} · Completed NFL games only</p></section>
}

function formationPlayerPosition(slot: { id: string; group: DefensivePositionGroup }, groupSlots: { id: string; group: DefensivePositionGroup }[]): CSSProperties {
  let left: number
  let top: number

  if (slot.group === 'DL') {
    const index = groupSlots.findIndex(({ id }) => id === slot.id)
    left = 50 + (index - (groupSlots.length - 1) / 2) * 8
    top = 76
  } else if (slot.group === 'LB') {
    const outsideLinebackers = groupSlots.filter(({ id }) => id.startsWith('OLB'))
    const insideLinebackers = groupSlots.filter(({ id }) => id.startsWith('ILB'))
    if (slot.id.startsWith('OLB')) {
      const index = outsideLinebackers.findIndex(({ id }) => id === slot.id)
      left = outsideLinebackers.length > 1 ? (index === 0 ? 34 : 66) : 38
    } else if (slot.id.startsWith('ILB')) {
      const index = insideLinebackers.findIndex(({ id }) => id === slot.id)
      left = insideLinebackers.length > 1 ? (index === 0 ? 46 : 54) : 50
    } else if (slot.id === 'MLB') {
      left = 47
    } else {
      const index = groupSlots.findIndex(({ id }) => id === slot.id)
      left = 50 + (index - (groupSlots.length - 1) / 2) * 14
    }
    top = 59
  } else if (slot.id === 'FS' || slot.id === 'SS') {
    left = slot.id === 'FS' ? 43 : 63
    top = slot.id === 'FS' ? 13 : 25
  } else if (slot.id === 'NICKEL') {
    left = 52
    top = 47
  } else {
    left = slot.id === 'CB1' ? 8 : slot.id === 'CB2' ? 20 : slot.id === 'CB3' ? 80 : 92
    top = 71
  }

  return { left: `${left}%`, top: `${top}%` }
}

function FormationVisual({ formation, roster, onChange }: { formation: DefensiveFormation; roster: RosterEntry[]; onChange: (formation: DefensiveFormation) => void }) {
  const slots = getFormationSlots(formation)
  return <div className="formation-panel">
    <div className="section-heading"><div><span className="eyebrow">DEFENSIVE ALIGNMENT</span><h2>Formation on the field</h2></div><label className="formation-select"><span className="sr-only">Choose defensive formation</span><select value={formation} onChange={(event) => onChange(event.target.value as DefensiveFormation)}><option value="3-4">3-4 base</option><option value="4-4">4-4 base</option><option value="4-3">4-3 base</option><option value="nickel">Nickel · 4-2-5</option><option value="dime">Dime · 4-1-6</option><option value="tampa-2">Tampa 2 · 4-3</option></select><ChevronDown size={14} /></label></div>
    <div className={`formation-field formation-${formation}`} aria-label={`${formation} defensive lineup`}>
      {(['DB', 'LB', 'DL'] as const).map((group) => {
        const groupSlots = slots.filter((slot) => slot.group === group)
        return groupSlots.map((slot) => {
          const entry = roster.find((item) => item.slot === slot.id)
          return <div className={`formation-player formation-player-${slot.group.toLowerCase()} ${entry ? 'formation-player-filled' : ''}`} key={slot.id} title={entry?.player.name ?? `${getFormationSlotLabel(slot.id)} empty`} style={formationPlayerPosition(slot, groupSlots)}>
            {entry ? <PlayerPhoto player={entry.player} variant="no-background" /> : <span className="formation-empty-photo"><UserRound size={34} strokeWidth={1.5} aria-hidden="true" /></span>}
            <strong>{entry ? entry.player.name.split(' ').slice(-1)[0] : 'Open'}</strong><small>{slot.id.replace(/\d+$/, '')}</small>
          </div>
        })
      })}
    </div>
    <p className="formation-note">{slots.length} starters · {ROSTER_LIMIT - slots.length} bench spots · Select a player slot below to adjust assignments.</p>
  </div>
}

type RosterStatColumn = { key: keyof DefensiveStats; label: string }
type RosterRowStyle = CSSProperties & { '--roster-stat-count': number }

function TeamRosterRow({
  slot,
  entry,
  columns,
  starterSlots,
  onOpen,
  onMove,
  onRelease,
  getMatchup,
}: {
  slot: string
  entry?: RosterEntry
  columns: RosterStatColumn[]
  starterSlots: string[]
  onOpen: (player: NflPlayer) => void
  onMove: (entry: RosterEntry, slot: string | null) => void
  onRelease: (entry: RosterEntry) => void
  getMatchup: (player: NflPlayer) => NflTeamMatchup | undefined
}) {
  const rowStyle: RosterRowStyle = { '--roster-stat-count': columns.length }
  return <div className={`team-roster-table-row ${entry ? 'team-roster-row-filled' : ''}`} role="row" style={rowStyle}>
    <div className="team-roster-identity" role="cell">
      <span className="slot-label">{getFormationSlotLabel(slot)}</span>
      {entry ? <PlayerPhoto player={entry.player} /> : <span className="player-photo roster-row-placeholder"><UserRound size={17} aria-hidden="true" /></span>}
      <span className="team-roster-player-copy">{entry
        ? <><PlayerButton player={entry.player} onOpen={onOpen} /><small>{entry.player.position} · {getNflTeam(entry.player.team)?.abbreviation ?? entry.player.team}</small></>
        : <><strong>Open roster spot</strong><small>{slot.startsWith('BENCH') ? 'Reserve defender' : 'Waiting for an eligible position player'}</small></>}</span>
      {entry && <div className="team-roster-actions"><label className="sr-only" htmlFor={`roster-slot-${entry.player.id}`}>Roster slot for {entry.player.name}</label><select id={`roster-slot-${entry.player.id}`} value={entry.slot ?? ''} onChange={(event) => onMove(entry, event.target.value || null)}><option value="">Bench</option>{starterSlots.filter((candidate) => compatibleSlot(entry.player, candidate)).map((candidate) => <option key={candidate} value={candidate}>{getFormationSlotLabel(candidate)}</option>)}</select><button type="button" className="team-roster-drop" onClick={() => onRelease(entry)}>Drop</button></div>}
    </div>
    <div className="team-roster-matchup" role="cell">{entry ? <PlayerMatchupCell player={entry.player} matchup={getMatchup(entry.player)} /> : <span>—</span>}</div>
    {columns.map(({ key }) => <span className="team-roster-stat" role="cell" key={key}>{entry ? formatNumber(entry.player.stats[key]) : '—'}</span>)}
  </div>
}

function TeamRosterSection({
  formation,
  roster,
  rosterLimit,
  onOpen,
  onMove,
  onRelease,
  getMatchup,
  displayStats,
}: {
  formation: DefensiveFormation
  roster: RosterEntry[]
  rosterLimit: number
  onOpen: (player: NflPlayer) => void
  onMove: (entry: RosterEntry, slot: string | null) => void
  onRelease: (entry: RosterEntry) => void
  getMatchup: (player: NflPlayer) => NflTeamMatchup | undefined
  displayStats: readonly IdpScoringRule[]
}) {
  const slots = sortFormationSlotsForDisplay(getFormationSlots(formation))
  const starterSlots = slots.map(({ id }) => id)
  const statColumns: RosterStatColumn[] = displayStats.map(({ key, short }) => ({ key, label: short }))
  const bench = roster.filter((entry) => !entry.slot)
  const rosterTable = (rows: { slot: string; entry?: RosterEntry }[], columns: RosterStatColumn[]) => {
    const rowStyle: RosterRowStyle = { '--roster-stat-count': columns.length }
    return <div className="team-roster-scroll" role="table">
      <div className="team-roster-table-row team-roster-table-header" role="row" style={rowStyle}>
        <span className="team-roster-identity" role="columnheader">PLAYER / SLOT</span>
        <span role="columnheader">NEXT MATCHUP</span>
        {columns.map(({ key, label }) => <span role="columnheader" key={key}>{label}</span>)}
      </div>
      {rows.map(({ slot, entry }) => <TeamRosterRow key={slot} slot={slot} entry={entry} columns={columns} starterSlots={starterSlots} onOpen={onOpen} onMove={onMove} onRelease={onRelease} getMatchup={getMatchup} />)}
    </div>
  }
  return <section className="panel team-roster-section" aria-label="Team roster">
    <div className="section-heading"><div><span className="eyebrow">YOUR 17-PLAYER ROSTER</span><h2>Roster</h2></div><span className="data-pill">{roster.length} / {rosterLimit} ROSTERED</span></div>
    <div className="team-roster-subsection"><div className="team-roster-subheading"><h3>Starting lineup</h3><span>{slots.length} formation-specific spots</span></div>
      {rosterTable(slots.map(({ id: slot }) => ({ slot, entry: roster.find((entry) => entry.slot === slot) })), statColumns)}
    </div>
    <div className="team-roster-subsection team-bench-subsection"><div className="team-roster-subheading"><h3>Bench</h3><span>{bench.length} / {Math.max(0, rosterLimit - slots.length)} reserved</span></div>
      {rosterTable(Array.from({ length: Math.max(0, rosterLimit - slots.length) }, (_, index) => {
        const slot = `BENCH${index + 1}`
        return { slot, entry: bench[index] }
      }), statColumns)}
    </div>
  </section>
}

function projectedPlayerPoints(player: NflPlayer | undefined) {
  if (!player) return null
  const recent = player.weeklyStats?.slice(0, 3) ?? []
  if (recent.length) return recent.reduce((sum, week) => sum + points(week.stats), 0) / recent.length
  return player.stats.games > 0 ? points(player.stats) / player.stats.games : null
}

function articleDate(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
}

function LeagueHomeChat({ messages, currentMemberId, error, onSend }: { messages: LeagueChatMessage[]; currentMemberId: string; error: string | null; onSend: (message: string) => Promise<void> }) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = draft.trim()
    if (!message || sending) return
    setSending(true)
    setSendError('')
    try {
      await onSend(message)
      setDraft('')
    } catch (requestError) {
      setSendError(requestError instanceof Error ? requestError.message : 'Could not post your message.')
    } finally {
      setSending(false)
    }
  }

  return <section className="league-home-section home-chat" aria-label="League message board">
    <div className="home-section-heading"><div><span className="eyebrow">THE GROUP THREAD</span><h2>League chat</h2></div><span className="home-live-indicator"><i /> LIVE</span></div>
    <div className="home-chat-messages" aria-live="polite">
      {messages.length ? messages.slice(-7).map((message) => <article className={`home-chat-message${message.memberId === currentMemberId ? ' home-chat-message-own' : ''}`} key={message.id}>
        <span className="home-chat-avatar" style={teamColorStyle(message.primaryColor, message.secondaryColor)} aria-hidden="true">{message.teamName.slice(0, 1).toUpperCase()}</span>
        <div><div className="home-chat-meta"><strong>{message.displayName}</strong><span>{message.teamName}</span><time dateTime={message.createdAt}>{new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(message.createdAt))}</time></div><p>{message.message}</p></div>
      </article>) : <div className="home-chat-empty"><MessageCircle size={20} /><p>No messages yet. Start the league conversation.</p></div>}
    </div>
    {(error || sendError) && <p className="home-inline-error" role="alert">{sendError || error}</p>}
    <form className="home-chat-compose" onSubmit={submitMessage}><label className="sr-only" htmlFor="league-home-message">Write a league message</label><input id="league-home-message" value={draft} maxLength={500} onChange={(event) => setDraft(event.target.value)} placeholder="Say something to the league…" /><button type="submit" aria-label="Send message" title="Send message" disabled={!draft.trim() || sending}><Send size={17} /></button></form>
  </section>
}

function LeagueAchievementRail({ achievements, teams }: { achievements: LeagueAchievement[]; teams: LeagueHomeTeam[] }) {
  const railRef = useRef<HTMLDivElement>(null)
  const [canScrollBack, setCanScrollBack] = useState(false)
  const [canScrollForward, setCanScrollForward] = useState(false)

  useEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const updateControls = () => {
      setCanScrollBack(rail.scrollLeft > 2)
      setCanScrollForward(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 2)
    }
    updateControls()
    rail.addEventListener('scroll', updateControls, { passive: true })
    const observer = new ResizeObserver(updateControls)
    observer.observe(rail)
    return () => {
      rail.removeEventListener('scroll', updateControls)
      observer.disconnect()
    }
  }, [achievements.length])

  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({
    left: direction * Math.max(railRef.current.clientWidth * 0.78, 260),
    behavior: 'smooth',
  })
  const teamsById = new Map(teams.map((team) => [team.id, team]))

  return <section className="league-home-section home-achievements" aria-label="Season accomplishments">
    <div className="home-section-heading home-achievements-heading"><div><span className="eyebrow">SEASON MOMENTS</span><h2>League accomplishments</h2></div><div className="home-achievement-controls"><button type="button" className="home-achievement-arrow" onClick={() => scroll(-1)} disabled={!canScrollBack} aria-label="Previous accomplishments"><ChevronLeft size={18} /></button><button type="button" className="home-achievement-arrow" onClick={() => scroll(1)} disabled={!canScrollForward} aria-label="More accomplishments"><ChevronRight size={18} /></button></div></div>
    {achievements.length ? <div className="home-achievement-rail" ref={railRef} tabIndex={0} aria-label="Accomplishments by completed week">
      {achievements.map((achievement) => {
        const team = teamsById.get(achievement.teamName)
          ?? teams.find(({ teamName }) => teamName === achievement.teamName)
        return <article className={`home-achievement-card home-achievement-${achievement.kind}`} key={achievement.id}>
          <div className="home-achievement-card-top"><span>WEEK {String(achievement.week).padStart(2, '0')}</span><span>{achievement.title}</span></div>
          <div className="home-achievement-team"><TeamNameTag name={achievement.teamName} primaryColor={team?.primaryColor} secondaryColor={team?.secondaryColor} imagePath={team?.teamImagePath} /></div>
          {achievement.playerName && <div className="home-achievement-player"><strong>{achievement.playerName}</strong><span>{achievement.playerPosition} · {achievement.playerPoints?.toFixed(1)} PTS</span></div>}
          <p>{achievement.detail}</p>
          {achievement.statLine?.length ? <div className="home-achievement-statline">{achievement.statLine.map((stat) => <span key={stat.label}><strong>{formatNumber(stat.value)}</strong><small>{stat.label}</small></span>)}</div> : <div className="home-achievement-mark" aria-hidden="true"><Shield size={22} /></div>}
        </article>
      })}
    </div> : <div className="home-achievements-empty"><span>AWAITING FINAL SCORES</span><p>Season accomplishments appear as league matchups are finalized.</p></div>}
  </section>
}

function LeagueHomeDashboard({ leagueName, season, week, teamLimit, teams, currentMemberId, achievements, freeAgents, articles, articlesLoading, articlesError, chatMessages, chatError, onSendMessage, onOpenPlayer, onNavigate }: {
  leagueName: string
  season: number
  week: number
  teamLimit: number
  teams: LeagueHomeTeam[]
  currentMemberId: string
  achievements: LeagueAchievement[]
  freeAgents: { player: NflPlayer; projection: number }[]
  articles: LeagueNewsArticle[]
  articlesLoading: boolean
  articlesError: boolean
  chatMessages: LeagueChatMessage[]
  chatError: string | null
  onSendMessage: (message: string) => Promise<void>
  onOpenPlayer: (player: NflPlayer) => void
  onNavigate: (view: View) => void
}) {
  const filledStandings = sortLeagueHomeTeams(teams)
  const standings = addVacantLeagueTeams(filledStandings, teamLimit)
  const feature = articles[0]

  return <div className="league-home-redesign">
    <header className="home-league-hero">
      <div className="home-league-hero-top"><span>FAMOUS <i /> LEAGUE ROOM</span><span>{season} SEASON <b>·</b> WEEK {String(week).padStart(2, '0')}</span></div>
      <div className="home-league-hero-main"><div><p className="eyebrow">YOUR LEAGUE, RIGHT NOW</p><h1>{leagueName}</h1><p className="home-league-subtitle">{teams.length} of {teamLimit} teams joined · Weekly defensive fantasy league</p></div><div className="home-league-actions"><button type="button" className="home-action-primary" onClick={() => onNavigate('team')}><Shield size={16} /> My team</button><button type="button" className="home-action-secondary" onClick={() => onNavigate('matchups')}>Matchups <ArrowUpRight size={15} /></button></div></div>
      <LeagueAchievementRail achievements={achievements} teams={teams} />
    </header>

    <div className="home-dashboard-grid">
      <section className="league-home-section home-standings" aria-label="League standings">
        <div className="home-section-heading"><div><span className="eyebrow">THE RACE</span><h2>League standings</h2></div><span className="home-section-meta">{season} SEASON</span></div>
        <div className="home-standings-table"><div className="home-standings-head"><span>TEAM</span><span>W-L-T</span><span>PF</span></div>{standings.map((team, index) => <div className={`home-standing-row${team.id === currentMemberId ? ' home-standing-row-mine' : ''}${team.isVacant ? ' home-standing-row-vacant' : ''}`} key={team.id}>
          <span className="home-standing-team"><b>{String(index + 1).padStart(2, '0')}</b><TeamNameTag name={team.teamName} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} imagePath={team.teamImagePath} /></span><span className="home-standing-record">{team.isVacant ? '—' : `${team.wins}-${team.losses}-${team.ties}`}</span><strong>{team.isVacant ? '—' : formatNumber(team.pointsFor)}</strong>
        </div>)}</div>
        <button type="button" className="home-text-link" onClick={() => onNavigate('league-rosters')}>League teams <ArrowRight size={14} /></button>
      </section>

      <section className="league-home-section home-news" aria-label="NFL news">
        <div className="home-section-heading"><div><span className="eyebrow">AROUND THE NFL</span><h2>News &amp; features</h2></div><a className="home-source-link" href="https://www.espn.com/nfl/" target="_blank" rel="noreferrer">ESPN <ArrowUpRight size={13} /></a></div>
        {feature ? <div className="home-news-content"><a className="home-feature-story" href={feature.url} target="_blank" rel="noreferrer">
          {feature.image ? <img className="home-feature-image" src={feature.image} alt="" /> : <div className="home-feature-image home-feature-image-empty"><Newspaper size={34} /></div>}
          <div className="home-feature-copy"><span className="home-story-kicker">FEATURED · ESPN NFL{feature.published ? ` · ${articleDate(feature.published)}` : ''}</span><h3>{feature.headline}</h3><p>{feature.description || 'Read the latest from around the NFL.'}</p><span className="home-read-link">Read story <ArrowUpRight size={14} /></span></div>
        </a><div className="home-news-list">{articles.slice(1, 5).map((article, index) => <a className="home-news-row" key={article.id} href={article.url} target="_blank" rel="noreferrer"><span className="home-news-index">0{index + 2}</span><span><strong>{article.headline}</strong><small>ESPN NFL{article.published ? ` · ${articleDate(article.published)}` : ''}</small></span><ArrowUpRight size={14} /></a>)}</div></div>
          : <div className="home-news-empty">{articlesLoading ? <span className="loading-pulse" /> : <Newspaper size={26} />}<p>{articlesError ? 'NFL headlines are temporarily unavailable.' : articlesLoading ? 'Loading the latest NFL stories…' : 'No NFL stories are available right now.'}</p><a href="https://www.espn.com/nfl/" target="_blank" rel="noreferrer">Browse NFL news <ArrowUpRight size={13} /></a></div>}
      </section>

      <section className="league-home-section home-free-agents" aria-label="Available free agents">
        <div className="home-section-heading"><div><span className="eyebrow">THE WAIVER WIRE</span><h2>Available leaders</h2></div><button type="button" className="home-source-link" onClick={() => onNavigate('players')}>All players <ArrowUpRight size={13} /></button></div>
        <p className="home-section-deck">Top unrostered defenders by recent fantasy points per game.</p>
        {freeAgents.length ? <div className="home-free-agent-list">{freeAgents.map(({ player, projection }, index) => <button type="button" className="home-free-agent" key={player.id} onClick={() => onOpenPlayer(player)}>
          <span className="home-free-agent-rank">0{index + 1}</span><PlayerPhoto player={player} large variant="no-background" /><span className="home-free-agent-copy"><strong>{player.name}</strong><small>{player.position} <i /> {player.team}</small></span><span className="home-free-agent-points"><strong>{formatNumber(projection)}</strong><small>PPG</small></span><TrendingUp className="home-free-agent-trend" size={17} />
        </button>)}</div> : <p className="home-empty-copy">Available-player data will appear when the player pool loads.</p>}
        <p className="home-data-note">Form guide uses the latest three available weekly scores; this is a recent average, not a provider projection.</p>
      </section>

      <LeagueHomeChat messages={chatMessages} currentMemberId={currentMemberId} error={chatError} onSend={onSendMessage} />
    </div>
  </div>
}

function MatchupComparison({ yourTeam, opponent, formation, onOpen }: { yourTeam: MockTeam; opponent: MockTeam; formation: DefensiveFormation; onOpen: (player: NflPlayer) => void }) {
  const slots = getStarterSlots(formation)
  const yourRoster = new Map(yourTeam.roster.map((entry) => [entry.slot, entry]))
  const opposingRoster = new Map(opponent.roster.map((entry) => [entry.slot, entry]))
  const yourTotal = slots.reduce((sum, slot) => sum + (projectedPlayerPoints(yourRoster.get(slot)?.player) ?? 0), 0)
  const opponentTotal = slots.reduce((sum, slot) => sum + (projectedPlayerPoints(opposingRoster.get(slot)?.player) ?? 0), 0)
  const advantage = yourTotal - opponentTotal
  return <section className="panel matchup-comparison-panel">
    <div className="matchup-comparison-header"><div><span className="eyebrow">WEEKLY FANTASY MATCHUP</span><h2>Projected points</h2></div><div className="projected-score" style={teamColorStyle(yourTeam.primaryColor, yourTeam.secondaryColor)}><TeamNameTag name={yourTeam.name} primaryColor={yourTeam.primaryColor} secondaryColor={yourTeam.secondaryColor} /><strong>{yourTotal ? formatNumber(yourTotal) : '—'}</strong><small>EST. POINTS</small></div><span className="matchup-comparison-vs">VS</span><div className="projected-score projected-score-opponent" style={teamColorStyle(opponent.primaryColor, opponent.secondaryColor)}><TeamNameTag name={opponent.name} primaryColor={opponent.primaryColor} secondaryColor={opponent.secondaryColor} /><strong>{opponentTotal ? formatNumber(opponentTotal) : '—'}</strong><small>EST. POINTS</small></div></div>
    <div className="comparison-list">{slots.map((slot) => {
      const yourEntry = yourRoster.get(slot)
      const opponentEntry = opposingRoster.get(slot)
      const yourPoints = projectedPlayerPoints(yourEntry?.player)
      const opponentPoints = projectedPlayerPoints(opponentEntry?.player)
      const difference = yourPoints !== null && opponentPoints !== null ? yourPoints - opponentPoints : null
      return <div className="comparison-row" key={slot}>
        <div className="comparison-player">{yourEntry ? <button className="comparison-player-button" onClick={() => onOpen(yourEntry.player)}><PlayerPhoto player={yourEntry.player} large /><span><strong>{yourEntry.player.name}</strong><small>{yourEntry.player.position} · {yourEntry.player.team}</small></span><b>{yourPoints !== null ? formatNumber(yourPoints) : '—'}</b></button> : <span className="comparison-empty"><UserRound size={25} /><small>Open {slot}</small></span>}</div>
        <div className={`advantage-pillar ${difference === null ? '' : difference >= 0 ? 'advantage-yours' : 'advantage-opponent'}`} aria-label={difference === null ? 'Projection unavailable' : `${difference >= 0 ? yourTeam.name : opponent.name} projected to lead by ${formatNumber(Math.abs(difference))} points`}>
          <span>{difference === null ? '—' : `${difference >= 0 ? '+' : '−'}${formatNumber(Math.abs(difference))}`}</span><small>{slot}</small>
        </div>
        <div className="comparison-player comparison-player-right">{opponentEntry ? <button className="comparison-player-button" onClick={() => onOpen(opponentEntry.player)}><b>{opponentPoints !== null ? formatNumber(opponentPoints) : '—'}</b><span><strong>{opponentEntry.player.name}</strong><small>{opponentEntry.player.position} · {opponentEntry.player.team}</small></span><PlayerPhoto player={opponentEntry.player} large /></button> : <span className="comparison-empty"><UserRound size={25} /><small>Open {slot}</small></span>}</div>
      </div>
    })}</div>
    <p className="matchup-source-note">Estimates use each player’s last three available weekly IDP scores, or season points per game when weekly logs are unavailable. Missing samples are shown as —.</p>
  </section>
}

function LoadingState({ label }: { label: string }) { return <div className="loading-card"><span className="loading-pulse" />{label}</div> }

const SCORING_STATS = IDP_SCORING_RULES
const DEFAULT_CATALOG_SCORING: Record<string, string> = {
  'Solo Tackles': '1.25',
  'Assisted Tackles': '0.75',
  'Combined Tackles': '0',
  'Special Teams Combined Tackles': '0',
  'Tackles for Loss': '1.5',
  'Tackles for Loss Yards': '0',
  'Missed Tackles': '-0.5',
  Sacks: '4',
  'Sack Yards': '0',
  'Quarterback Hits': '1.5',
  'Quarterback Hurries': '1',
  'Quarterback Knockdowns': '1.5',
  'Batted Passes': '1.5',
  Interceptions: '5',
  'Interception Return Yards': '0.1',
  'Defensive Return Touchdowns': '6',
  'Passes Defended': '2.5',
  'Defensive Targets': '0',
  'Defensive Completions Allowed': '-0.25',
  'Forced Fumbles': '3',
  'Fumble Recoveries': '3',
  'Interception Returns': '0.5',
  Safeties: '5',
  'Defensive Touchdowns': '6',
  'Interception Return Touchdowns': '6',
  'Special Teams Solo Tackles': '0.75',
  'Special Teams Assisted Tackles': '0.5',
  'Special Teams Blocked Kicks': '3',
  'Special Teams Blocked Punts': '3',
  'Special Teams Forced Fumbles': '3',
  'Special Teams Fumble Recoveries': '2',
  Blitzes: '0',
}

export default function FamousIdpApp({ user, demoMode = false }: { user: { id: string; name: string; email: string }; demoMode?: boolean }) {
  const [view, setView] = useState<View>('league-home')
  const [openNavigationMenu, setOpenNavigationMenu] = useState<'league' | 'players' | 'opposing-teams' | null>(null)
  const [selectedOpposingTeamId, setSelectedOpposingTeamId] = useState<string | null>(null)
  const [manageLeaguesOpen, setManageLeaguesOpen] = useState(false)
  const [matchupWeek, setMatchupWeek] = useState<number | null>(null)
  const navigationRef = useRef<HTMLElement | null>(null)
  const manageLeaguesButtonRef = useRef<HTMLButtonElement>(null)
  const activeLeagueSelectRef = useRef<HTMLSelectElement>(null)
  useEffect(() => {
    if (!openNavigationMenu) return
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !navigationRef.current?.contains(event.target)) setOpenNavigationMenu(null)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpenNavigationMenu(null)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [openNavigationMenu])
  useEffect(() => {
    const scrollTimeouts = new Map<HTMLElement, number>()
    const markScrolling = (event: Event) => {
      const element = event.target === document
        ? document.documentElement
        : event.target instanceof HTMLElement
          ? event.target
          : null
      if (!element) return
      element.classList.add('is-scrolling')
      const existingTimeout = scrollTimeouts.get(element)
      if (existingTimeout !== undefined) window.clearTimeout(existingTimeout)
      scrollTimeouts.set(element, window.setTimeout(() => {
        element.classList.remove('is-scrolling')
        scrollTimeouts.delete(element)
      }, 850))
    }
    document.addEventListener('scroll', markScrolling, true)
    return () => {
      document.removeEventListener('scroll', markScrolling, true)
      for (const [element, timeout] of scrollTimeouts) {
        window.clearTimeout(timeout)
        element.classList.remove('is-scrolling')
      }
    }
  }, [])
  useEffect(() => {
    if (!manageLeaguesOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setManageLeaguesOpen(false)
      manageLeaguesButtonRef.current?.focus()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [manageLeaguesOpen])
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(null)
  const [newLeagueName, setNewLeagueName] = useState('')
  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamLimit, setNewTeamLimit] = useState('10')
  const [joinToken, setJoinToken] = useState('')
  const [joinTeamName, setJoinTeamName] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [leagueBusy, setLeagueBusy] = useState(false)
  const [teamSettingsDraft, setTeamSettingsDraft] = useState<TeamSettingsDraft | null>(null)
  const [teamSettingsBusy, setTeamSettingsBusy] = useState(false)
  const [teamSettingsError, setTeamSettingsError] = useState('')
  const [teamSettingsSection, setTeamSettingsSection] = useState<TeamCustomizationSection>('identity')
  const [teamImagePickerOpen, setTeamImagePickerOpen] = useState(false)
  const [teamImagePickerMode, setTeamImagePickerMode] = useState<'upload' | 'library'>('upload')
  const [teamImagePickerOriginal, setTeamImagePickerOriginal] = useState<TeamImageDraft | null>(null)
  const [localTeamCustomization, setLocalTeamCustomization] = useState<TeamCustomization>(() => ({
    ...DEFAULT_TEAM_CUSTOMIZATION,
    teamImagePath: getDefaultTeamImagePath(user.id),
    featuredPlayerIds: [],
  }))
  const [scoringDraft, setScoringDraft] = useState<{ leagueId: string; values: Record<string, string>; enabledStatKeys: string[] } | null>(null)
  const [profile, setProfile] = useState<NflPlayer | null>(null)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const [position, setPosition] = useState('All')
  const [teamFilter, setTeamFilter] = useState('All')
  const [injuryFilter, setInjuryFilter] = useState('All')
  const [rosterFilter, setRosterFilter] = useState('All')
  const [sortBy, setSortBy] = useState<PlayerSort>('pointsPerGame')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [playerTableMode, setPlayerTableMode] = useState<PlayerTableMode>('core')
  const [playerFilterSheetOpen, setPlayerFilterSheetOpen] = useState(false)
  const [leagueSettingsSection, setLeagueSettingsSection] = useState<LeagueSettingsSection>('general')
  const [playerLimit, setPlayerLimit] = useState(60)
  const [draftLimit, setDraftLimit] = useState(24)
  const [message, setMessage] = useState('')
  const [previewHomeMessages, setPreviewHomeMessages] = useState<LeagueChatMessage[]>([])
  const [previewScoringValues, setPreviewScoringValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(defensiveStatCatalog.map((stat) => [stat.id, DEFAULT_CATALOG_SCORING[stat.name] ?? '0'])),
  )
  const [localLeague, setLocalLeague] = useState<LeagueSnapshot>(() => ({ ...createInitialLeague(), revision: 1 }))
  const localLeagueRef = useRef(localLeague)
  const changeSort = (nextSort: PlayerSort) => {
    if (nextSort === sortBy) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc')
    else {
      setSortBy(nextSort)
      setSortDirection(defaultSortDirection(nextSort))
    }
  }
  useEffect(() => {
    const previewUrl = teamSettingsDraft?.imagePreviewUrl
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }
  }, [teamSettingsDraft?.imagePreviewUrl])
  const { data: directory, error: directoryError, isLoading: directoryLoading } = useSWR<LeagueDirectoryResponse>(demoMode ? null : '/api/leagues', fetchJson, { refreshInterval: 15000, revalidateOnFocus: true })
  const activeLeagueId = selectedLeagueId ?? directory?.leagues[0]?.leagueId ?? null
  const { data: managedLeague, error: managedLeagueError, isLoading: managedLeagueLoading, isValidating: managedLeagueValidating, mutate: refreshManagedLeague } = useSWR<ManagedLeagueDetails>(activeLeagueId ? `/api/leagues/${activeLeagueId}` : null, fetchJson, { refreshInterval: 3000, revalidateOnFocus: true })
  const activeScoringDraft = scoringDraft && scoringDraft.leagueId === managedLeague?.league.id ? scoringDraft : null
  const scoringValues = activeScoringDraft
    ? activeScoringDraft.values
    : Object.fromEntries(SCORING_STATS.map(({ key, points }) => [
      key,
      String(managedLeague?.league.scoring[key] ?? points),
    ]))
  const enabledPlayerStatKeys = activeScoringDraft?.enabledStatKeys ?? getEnabledPlayerStatKeys(managedLeague?.league.scoring)
  const playerDisplayStats = IDP_SCORING_RULES.filter(({ availability, key }) =>
    availability === 'AVAILABLE' && enabledPlayerStatKeys.includes(key),
  )
  const { data: remoteLeague, error: leagueError, isLoading: leagueLoading } = useSWR<LeagueSnapshot>(null, fetchJson, { refreshInterval: 10000, revalidateOnFocus: true })
  const league = demoMode ? localLeague : remoteLeague
  const { data: playerData, error: playerError, isLoading: playersLoading } = useSWR<PlayerResponse>('/api/players', fetchJson, { revalidateOnFocus: false, dedupingInterval: 300000 })
  const { data: homeNewsData, error: homeNewsError, isLoading: homeNewsLoading } = useSWR<{ articles: LeagueNewsArticle[] }>('/api/nfl-news', fetchJson, { revalidateOnFocus: false, refreshInterval: 900000 })
  const { data: homeChatData, error: homeChatError, mutate: refreshHomeChat } = useSWR<{ messages: LeagueChatMessage[] }>(!demoMode && activeLeagueId ? `/api/leagues/${activeLeagueId}/messages` : null, fetchJson, { refreshInterval: 5000 })
  const roster = league?.teams.find((team) => team.id === 'you')?.roster ?? []
  const opponentRoster = league?.teams.find((team) => team.id === 'opponent')?.roster ?? []
  const players = playerData?.players ?? []
  const activeManagedMember = managedLeague?.members.find((member) => member.id === managedLeague.currentMemberId)
  const currentPairing = managedLeague?.matchups.find((matchup) =>
    matchup.week === managedLeague.league.currentWeek
    && (matchup.homeMemberId === managedLeague.currentMemberId || matchup.awayMemberId === managedLeague.currentMemberId),
  )
  const currentOpponentId = currentPairing
    ? currentPairing.homeMemberId === managedLeague?.currentMemberId ? currentPairing.awayMemberId : currentPairing.homeMemberId
    : undefined
  const activeManagedOpponent = managedLeague?.members.find((member) => member.id === currentOpponentId)
  async function sendHomeChatMessage(messageText: string) {
    if (demoMode) {
      const demoTeam = localLeague.teams.find((team) => team.id === 'you')
      setPreviewHomeMessages((current) => [...current, {
        id: String(Date.now()),
        memberId: 'you',
        message: messageText,
        createdAt: new Date().toISOString(),
        displayName: user.name,
        teamName: demoTeam?.name ?? 'Your team',
        primaryColor: demoTeam?.primaryColor ?? DEFAULT_TEAM_PRIMARY_COLOR,
        secondaryColor: demoTeam?.secondaryColor ?? DEFAULT_TEAM_SECONDARY_COLOR,
      }])
      return
    }
    if (!activeLeagueId) throw new Error('Choose a league before posting.')
    const response = await fetch(`/api/leagues/${activeLeagueId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: messageText }),
    })
    const result = await response.json() as { error?: string }
    if (!response.ok) throw new Error(result.error ?? 'Could not post your message.')
    await refreshHomeChat()
  }
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players])
  const openProfile = (player: NflPlayer) => setProfile(playersById.get(player.id) ?? player)
  const freshPlayer = (player: NflPlayer) => playersById.get(player.id) ?? player
  const managedRoster: RosterEntry[] = activeManagedMember?.roster.map((entry) => ({ player: freshPlayer(entry.player), slot: entry.slot })) ?? []
  const managedOpponentRoster: RosterEntry[] = activeManagedOpponent?.roster.map((entry) => ({ player: freshPlayer(entry.player), slot: entry.slot })) ?? []
  const playerMatchupError = playerError ? 'Player and matchup data could not be loaded.' : playerData?.matchupError ?? null
  const currentProfile = profile ? playersById.get(profile.id) ?? profile : null
  const draftedIds = useMemo(() => {
    if (managedLeague) return new Set(managedLeague.members.flatMap((member) => member.picks.map((pick) => pick.player.id)))
    return new Set(league?.picks.map((pick) => pick.player.id) ?? [])
  }, [league?.picks, managedLeague])
  const availablePlayers = useMemo(() => players.filter((player) => !draftedIds.has(player.id)), [players, draftedIds])
  const positionRanks = useMemo(() => {
    const ranks = new Map<string, { rank: number; total: number }>()
    const positions = [...new Set(players.map((player) => player.position))].sort()
    for (const playerPosition of positions) {
      const rankedPlayers = sortPlayers(players.filter((player) => player.position === playerPosition && player.stats.games > 0), 'points')
      rankedPlayers.forEach((player, index) => ranks.set(player.id, { rank: index + 1, total: rankedPlayers.length }))
    }
    return ranks
  }, [players])
  const matchupForPlayer = (player: NflPlayer) => getPlayerMatchup(player, playerData?.matchups)
  const filteredPlayers = useMemo(() => sortPlayers(players.filter((player) => {
    const matchesText = `${player.name} ${player.team} ${getNflTeam(player.team)?.name ?? ''} ${player.position} ${player.group} ${player.injuryStatus} ${player.college ?? ''} ${player.number ?? ''} ${player.age ?? ''} ${player.height ?? ''} ${player.weight ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesText &&
      (group === 'All' || player.group === group) &&
      (position === 'All' || player.position === position) &&
      (teamFilter === 'All' || (getNflTeam(player.team)?.abbreviation ?? player.team) === teamFilter) &&
      (injuryFilter === 'All' || player.injuryStatus === injuryFilter) &&
      (rosterFilter === 'All' || (rosterFilter === 'Drafted' ? draftedIds.has(player.id) : !draftedIds.has(player.id)))
  }), sortBy, playerData?.matchups, positionRanks, sortDirection), [players, query, group, position, teamFilter, injuryFilter, rosterFilter, draftedIds, sortBy, sortDirection, playerData?.matchups, positionRanks])
  const draftPlayers = useMemo(() => sortPlayers(availablePlayers.filter((player) => {
    const matchesText = `${player.name} ${player.team} ${player.position}`.toLowerCase().includes(query.toLowerCase())
    return matchesText &&
      (group === 'All' || player.group === group) &&
      (position === 'All' || player.position === position) &&
      (teamFilter === 'All' || player.team === teamFilter)
  }), sortBy, playerData?.matchups, positionRanks), [availablePlayers, query, group, position, teamFilter, sortBy, playerData?.matchups, positionRanks])

  async function runAction(action: LeagueAction) {
    setMessage('')
    if (demoMode) {
      const current = localLeagueRef.current
      const updated = { ...applyLeagueAction(current, action), revision: current.revision + 1 }
      localLeagueRef.current = updated
      setLocalLeague(updated)
      return updated
    }
    const response = await fetch('/api/mock-league', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error ?? 'League update failed.')
    await mutate('/api/mock-league', result, { revalidate: false })
    return result as LeagueSnapshot
  }

  async function handlePick(player: NflPlayer) {
    try {
      let updated = await runAction({ type: 'pick', player })
      let automaticPicks = 0
      while (updated.draftStatus === 'active' && getNextPickTeam(updated) === 'opponent' && automaticPicks < 2) {
        const topAvailable = players.filter((candidate) => !updated.picks.some((pick) => pick.player.id === candidate.id)).sort((a, b) => points(b.stats) - points(a.stats))[0]
        if (!topAvailable) break
        updated = await runAction({ type: 'pick', player: topAvailable })
        automaticPicks += 1
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not make that pick.') }
  }

  async function safely(action: LeagueAction) {
    try { await runAction(action) } catch (error) { setMessage(error instanceof Error ? error.message : 'League update failed.') }
  }

  async function signOut() {
    try {
      const { error } = await createClient().auth.signOut()
      if (error) throw error
      window.location.assign('/')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not sign out.')
    }
  }

  async function managedRequest(url: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) {
    setMessage('')
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error ?? 'League update failed.')
    if (activeLeagueId) await mutate(`/api/leagues/${activeLeagueId}`)
    await mutate('/api/leagues')
    return result
  }

  async function managedAction(url: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) {
    try {
      return await managedRequest(url, method, body)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'League update failed.')
      return null
    }
  }

  async function createManagedLeague(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setLeagueBusy(true)
    try {
      const response = await fetch('/api/leagues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newLeagueName, teamName: newTeamName, teamLimit: Number(newTeamLimit) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not create league.')
      setSelectedLeagueId(result.league.id)
      setNewLeagueName('')
      setNewTeamName('')
      await mutate('/api/leagues')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not create league.')
    } finally {
      setLeagueBusy(false)
    }
  }

  async function joinManagedLeague(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setLeagueBusy(true)
    try {
      let token = joinToken.trim()
      if (token.includes('/')) token = new URL(token).searchParams.get('token') ?? ''
      const response = await fetch('/api/leagues/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, teamName: joinTeamName }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not join league.')
      setSelectedLeagueId(result.member.leagueId)
      setJoinToken('')
      setJoinTeamName('')
      await mutate('/api/leagues')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not join league.')
    } finally {
      setLeagueBusy(false)
    }
  }

  async function deleteManagedLeague(leagueId = activeLeagueId, leagueName = managedLeague?.league.name) {
    if (!leagueId || !leagueName) return
    if (!window.confirm(`Delete "${leagueName}"? This permanently removes the league and its data for all members.`)) return
    setMessage('')
    setLeagueBusy(true)
    try {
      const response = await fetch(`/api/leagues/${leagueId}`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not delete this league.')
      if (activeLeagueId === leagueId) {
        const nextLeagueId = directory?.leagues.find((league) => league.leagueId !== leagueId)?.leagueId ?? null
        setSelectedLeagueId(nextLeagueId)
      }
      setInviteUrl('')
      setMessage('League deleted.')
      await mutate('/api/leagues')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not delete this league.')
    } finally {
      setLeagueBusy(false)
    }
  }

  async function createInvite() {
    if (!activeLeagueId) return
    setMessage('')
    setInviteUrl('')
    try {
      const response = await fetch(`/api/leagues/${activeLeagueId}/invites`, { method: 'POST' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not create an invite.')
      setInviteUrl(result.inviteUrl)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not create an invite.')
    }
  }

  async function finalizeManagedResults() {
    if (!activeLeagueId) return
    setMessage('')
    try {
      const response = await fetch(`/api/leagues/${activeLeagueId}/results`, { method: 'POST' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not finalize weekly results.')
      await mutate(`/api/leagues/${activeLeagueId}`)
      await mutate('/api/leagues')
      setMessage(`Week ${result.week} results finalized.`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not finalize weekly results.')
    }
  }

  async function saveManagedScoring() {
    if (!managedLeague) return
    try {
      await managedRequest(`/api/leagues/${managedLeague.league.id}`, 'PATCH', {
        scoring: buildLeagueScoringSettings(
          Object.fromEntries(SCORING_STATS.map(({ key }) => [key, Number(scoringValues[key])])),
          enabledPlayerStatKeys,
        ),
      })
      setMessage('League scoring settings saved.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save league scoring settings.')
    }
  }

  function openTeamSettings(section: TeamCustomizationSection = 'identity', openImagePicker = false) {
    setTeamSettingsError('')
    setTeamSettingsSection(section)
    setTeamImagePickerOpen(openImagePicker)
    setTeamImagePickerMode('upload')
    setTeamImagePickerOriginal(null)
    if (demoMode) {
      const team = league?.teams.find((item) => item.id === 'you')
      if (!team || !league) return
      setTeamSettingsDraft({
        displayName: team.manager,
        teamName: team.name,
        formation: league.formation ?? DEFAULT_FORMATION,
        ...localTeamCustomization,
        featuredPlayerIds: [...localTeamCustomization.featuredPlayerIds],
        imageFile: null,
        imagePreviewUrl: null,
      })
      if (openImagePicker) setTeamImagePickerOriginal({ teamImagePath: localTeamCustomization.teamImagePath, imageFile: null })
      return
    }
    if (!activeManagedMember || !managedLeague) return
    setTeamSettingsDraft({
      displayName: activeManagedMember.displayName,
      teamName: activeManagedMember.teamName,
      formation: managedLeague.formation,
      ...managedLeague.customization,
      featuredPlayerIds: [...managedLeague.customization.featuredPlayerIds],
      imageFile: null,
      imagePreviewUrl: null,
    })
    if (openImagePicker) setTeamImagePickerOriginal({ teamImagePath: managedLeague.customization.teamImagePath, imageFile: null })
  }

  function closeTeamSettings() {
    if (teamSettingsBusy) return
    setTeamImagePickerOpen(false)
    setTeamImagePickerOriginal(null)
    setTeamSettingsDraft(null)
  }

  function showTeamImagePicker() {
    if (!teamSettingsDraft) return
    setTeamImagePickerOriginal({
      teamImagePath: teamSettingsDraft.teamImagePath,
      imageFile: teamSettingsDraft.imageFile,
    })
    setTeamImagePickerMode('upload')
    setTeamImagePickerOpen(true)
  }

  function closeTeamImagePicker(keepSelection: boolean) {
    if (!keepSelection && teamImagePickerOriginal) {
      setTeamSettingsDraft((draft) => draft ? {
        ...draft,
        ...teamImagePickerOriginal,
        imagePreviewUrl: teamImagePickerOriginal.imageFile ? URL.createObjectURL(teamImagePickerOriginal.imageFile) : null,
      } : draft)
    }
    setTeamImagePickerOpen(false)
    setTeamImagePickerOriginal(null)
  }

  function chooseTeamImage(file: File | undefined) {
    if (!file || !teamSettingsDraft) return
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowedTypes.includes(file.type)) {
      setTeamSettingsError('Choose a JPG, PNG, WebP, or GIF image.')
      return
    }
    if (file.size === 0 || file.size > TEAM_IMAGE_MAX_BYTES) {
      setTeamSettingsError('Choose an image between 1 byte and 5 MB.')
      return
    }
    setTeamSettingsError('')
    setTeamSettingsDraft((draft) => draft ? {
      ...draft,
      imageFile: file,
      imagePreviewUrl: URL.createObjectURL(file),
    } : draft)
  }

  async function saveTeamSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!teamSettingsDraft) return
    setTeamSettingsBusy(true)
    setTeamSettingsError('')
    let uploadedImagePath: string | null = null
    let previousImageCleanupFailed = false
    try {
      if (demoMode) {
        if (teamSettingsDraft.imageFile) throw new Error('Image uploads are available for signed-in teams with Supabase configured.')
        const current = localLeagueRef.current
        const updated: LeagueSnapshot = {
          ...current,
          teams: current.teams.map((team) => team.id === 'you' ? {
            ...team,
            name: teamSettingsDraft.teamName.trim(),
            manager: teamSettingsDraft.displayName.trim(),
          } : team),
          revision: current.revision + 1,
        }
        localLeagueRef.current = updated
        setLocalLeague(updated)
        setLocalTeamCustomization({
          primaryColor: teamSettingsDraft.primaryColor,
          secondaryColor: teamSettingsDraft.secondaryColor,
          accentColor: teamSettingsDraft.accentColor,
          tagline: teamSettingsDraft.tagline?.trim() || null,
          teamImagePath: teamSettingsDraft.teamImagePath,
          featuredPlayerIds: teamSettingsDraft.featuredPlayerIds,
        })
      } else {
        if (!managedLeague || !activeLeagueId) return
        let teamImagePath = teamSettingsDraft.teamImagePath
        if (teamSettingsDraft.imageFile) {
          const extensionByType: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }
          teamImagePath = `${user.id}/${activeLeagueId}/${crypto.randomUUID()}.${extensionByType[teamSettingsDraft.imageFile.type]}`
          const { error } = await createClient().storage.from(TEAM_IMAGE_BUCKET).upload(teamImagePath, teamSettingsDraft.imageFile, {
            cacheControl: '31536000',
            contentType: teamSettingsDraft.imageFile.type,
            upsert: false,
          })
          if (error) throw new Error(`Could not upload team image: ${error.message}`)
          uploadedImagePath = teamImagePath
        }
        try {
          await managedRequest(`/api/leagues/${managedLeague.league.id}`, 'PATCH', {
            displayName: teamSettingsDraft.displayName,
            teamName: teamSettingsDraft.teamName,
            customization: {
              primaryColor: teamSettingsDraft.primaryColor,
              secondaryColor: teamSettingsDraft.secondaryColor,
              accentColor: teamSettingsDraft.accentColor,
              tagline: teamSettingsDraft.tagline,
              teamImagePath,
              featuredPlayerIds: teamSettingsDraft.featuredPlayerIds,
            },
          })
        } catch (error) {
          if (uploadedImagePath) {
            const { error: cleanupError } = await createClient().storage.from(TEAM_IMAGE_BUCKET).remove([uploadedImagePath])
            if (cleanupError) throw new Error(`${error instanceof Error ? error.message : 'Could not save your team settings.'} The unused uploaded image could not be removed.`)
          }
          throw error
        }
        const previousImagePath = managedLeague.customization.teamImagePath
        if (previousImagePath && previousImagePath !== teamImagePath && !isTeamImageLibraryPath(previousImagePath)) {
          const { error } = await createClient().storage.from(TEAM_IMAGE_BUCKET).remove([previousImagePath])
          previousImageCleanupFailed = Boolean(error)
        }
      }
      setTeamImagePickerOpen(false)
      setTeamImagePickerOriginal(null)
      setTeamSettingsDraft(null)
      setMessage(previousImageCleanupFailed
        ? 'Team customization saved, but the previous image could not be removed.'
        : 'Team customization saved.')
    } catch (error) {
      setTeamSettingsError(error instanceof Error ? error.message : 'Could not save your team settings.')
    } finally {
      setTeamSettingsBusy(false)
    }
  }

  function renderTeamSettingsDialog() {
    if (!teamSettingsDraft) return null
    const imagePreviewUrl = teamSettingsDraft.imagePreviewUrl ?? getTeamImageUrl(teamSettingsDraft.teamImagePath)
    const featuredPlayerIds = [...teamSettingsDraft.featuredPlayerIds, null, null, null].slice(0, 3)
    const selectableRoster = demoMode
      ? roster.map((entry) => entry.player)
      : activeManagedMember?.roster.map((entry) => entry.player) ?? []
    const updateFeaturedPlayer = (index: number, playerId: string) => {
      const updated = [...featuredPlayerIds]
      updated[index] = playerId || null
      setTeamSettingsDraft((draft) => draft ? { ...draft, featuredPlayerIds: updated } : draft)
    }
    const updateTeamColor = (key: 'primaryColor' | 'secondaryColor' | 'accentColor', value: string) => {
      setTeamSettingsDraft((draft) => draft ? { ...draft, [key]: value } : draft)
    }
    const colorField = (key: 'primaryColor' | 'secondaryColor' | 'accentColor', label: string) => {
      const value = teamSettingsDraft[key]
      const valid = isTeamHexColor(value)
      return <label className="team-color-field" key={key}><span>{label}</span>
        <input aria-label={`${label} visual picker`} type="color" value={valid ? value : DEFAULT_TEAM_CUSTOMIZATION[key]} onChange={(event) => updateTeamColor(key, event.target.value)} />
        <input aria-label={`${label} HEX value`} className="team-hex-input" type="text" inputMode="text" maxLength={7} pattern="#[0-9a-fA-F]{6}" value={value} onChange={(event) => updateTeamColor(key, event.target.value)} />
      </label>
    }
    return <div className="team-settings-backdrop" onClick={closeTeamSettings}>
      <section className="team-settings-dialog" style={teamColorStyle(teamSettingsDraft.primaryColor, teamSettingsDraft.secondaryColor, teamSettingsDraft.accentColor)} role="dialog" aria-modal="true" aria-labelledby="team-settings-title" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') closeTeamSettings() }}>
        <div className="team-settings-heading"><div><span className="eyebrow">MY TEAM</span><h2 id="team-settings-title">Customize your franchise</h2></div><button type="button" className="icon-control" aria-label="Close team settings" disabled={teamSettingsBusy} onClick={closeTeamSettings}><X size={18} /></button></div>
        <div className="team-settings-preview" style={teamColorStyle(teamSettingsDraft.primaryColor, teamSettingsDraft.secondaryColor, teamSettingsDraft.accentColor)}><img src={imagePreviewUrl} alt="" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} /><span><strong>{teamSettingsDraft.teamName || 'Your team name'}</strong><small>{teamSettingsDraft.tagline || 'Your franchise, your identity'}</small></span></div>
        <div className="team-settings-layout">
          <nav className="team-settings-nav" aria-label="Team customization sections">
            {([['identity', 'Team Identity', UserRound], ['colors', 'Team Colors', Palette], ['image', 'Team Image', ImagePlus], ['featured', 'Face of the Team', Shield]] as const).map(([id, label, Icon]) => <button key={id} type="button" className={teamSettingsSection === id ? 'team-settings-nav-active' : ''} onClick={() => setTeamSettingsSection(id)}><Icon size={16} /><span>{label}</span></button>)}
          </nav>
          <form onSubmit={saveTeamSettings} className="team-settings-form">
            {teamSettingsSection === 'identity' && <section className="team-settings-section"><span className="eyebrow">TEAM IDENTITY</span>
              <label>Team name<input autoFocus required maxLength={60} value={teamSettingsDraft.teamName} onChange={(event) => setTeamSettingsDraft((draft) => draft ? { ...draft, teamName: event.target.value } : draft)} /><small>League team name; other managers see this name in league views.</small></label>
              <label>Manager name<input required maxLength={60} value={teamSettingsDraft.displayName} onChange={(event) => setTeamSettingsDraft((draft) => draft ? { ...draft, displayName: event.target.value } : draft)} /></label>
              <label>Tagline <span className="team-character-count">{(teamSettingsDraft.tagline ?? '').length}/{TEAM_TAGLINE_MAX_LENGTH}</span><input maxLength={TEAM_TAGLINE_MAX_LENGTH} placeholder="A short phrase for your franchise" value={teamSettingsDraft.tagline ?? ''} onChange={(event) => setTeamSettingsDraft((draft) => draft ? { ...draft, tagline: event.target.value } : draft)} /></label>
            </section>}
            {teamSettingsSection === 'colors' && <section className="team-settings-section"><span className="eyebrow">TEAM COLORS</span><p className="team-settings-help">These colors style only your My Team page.</p>
              <div className="team-color-presets">{TEAM_COLOR_PRESETS.map(({ name, colors }) => <button type="button" key={name} onClick={() => setTeamSettingsDraft((draft) => draft ? { ...draft, primaryColor: colors[0], secondaryColor: colors[1], accentColor: colors[2] } : draft)}><span>{colors.map((color) => <i key={color} style={{ backgroundColor: color }} />)}</span>{name}</button>)}</div>
              <div className="team-color-fields">{colorField('primaryColor', 'Primary Color')}{colorField('secondaryColor', 'Secondary Color')}{colorField('accentColor', 'Accent Color')}</div>
              <button type="button" className="team-reset-colors" onClick={() => setTeamSettingsDraft((draft) => draft ? {
                ...draft,
                primaryColor: DEFAULT_TEAM_CUSTOMIZATION.primaryColor,
                secondaryColor: DEFAULT_TEAM_CUSTOMIZATION.secondaryColor,
                accentColor: DEFAULT_TEAM_CUSTOMIZATION.accentColor,
              } : draft)}><Palette size={14} /> Reset colors to default</button>
            </section>}
            {teamSettingsSection === 'image' && <section className="team-settings-section"><span className="eyebrow">TEAM IMAGE</span><div className="team-image-edit-preview"><img src={imagePreviewUrl} alt="Team image preview" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} /><div><strong>{isTeamImageLibraryPath(teamSettingsDraft.teamImagePath) && !teamSettingsDraft.imageFile ? 'Stock helmet' : teamSettingsDraft.teamImagePath || teamSettingsDraft.imageFile ? 'Custom team image' : 'Default helmet'}</strong><small>Displayed on your My Team page.</small></div></div>
              <button type="button" className="team-image-change" onClick={showTeamImagePicker}><ImagePlus size={16} /> Choose or upload image</button>
              {(teamSettingsDraft.teamImagePath || teamSettingsDraft.imageFile) && <button type="button" className="team-image-remove" onClick={() => setTeamSettingsDraft((draft) => draft ? { ...draft, teamImagePath: null, imageFile: null, imagePreviewUrl: null } : draft)}><Trash2 size={15} /> Remove team image</button>}
              <p className="team-settings-help">Your default helmet remains available whenever no custom image is selected.</p>
            </section>}
            {teamSettingsSection === 'featured' && <section className="team-settings-section"><span className="eyebrow">FACE OF THE TEAM</span><p className="team-settings-help">Choose up to three players on your current roster. These selections are only for display and never affect lineup or scoring.</p>
              <div className="team-featured-editor">{featuredPlayerIds.map((playerId, index) => {
                const player = playerId ? selectableRoster.find((rosterPlayer) => rosterPlayer.id === playerId) : undefined
                const title = ['Face of the Franchise', 'Second Featured Player', 'Third Featured Player'][index]
                return <article className={`team-featured-slot ${index === 0 ? 'team-featured-slot-primary' : ''}`} key={title}>
                  <span>{index === 0 ? '01 · PRIMARY' : `0${index + 1} · FEATURED`}</span>
                  {player ? <div className="team-featured-selected"><PlayerPhoto player={freshPlayer(player)} large={index === 0} variant="no-background" /><strong>{player.name}</strong><small>{player.position} · {player.team}</small></div> : <div className="team-featured-placeholder"><UserRound size={20} />{playerId ? 'No longer on your current roster' : 'Choose a player'}</div>}
                  <label className="sr-only" htmlFor={`featured-player-${index}`}>{title}</label>
                  <select id={`featured-player-${index}`} value={playerId ?? ''} onChange={(event) => updateFeaturedPlayer(index, event.target.value)}><option value="">Leave this spot empty</option>{selectableRoster.map((rosterPlayer) => <option key={rosterPlayer.id} value={rosterPlayer.id} disabled={featuredPlayerIds.some((selected, selectedIndex) => selected === rosterPlayer.id && selectedIndex !== index)}>{rosterPlayer.name} · {rosterPlayer.position}</option>)}</select>
                </article>
              })}</div>
            </section>}
            {teamSettingsError && <p className="team-settings-error" role="alert">{teamSettingsError}</p>}
            <div className="team-settings-actions"><button type="button" className="subtle-button" disabled={teamSettingsBusy} onClick={closeTeamSettings}>Cancel</button><button type="submit" className="button-primary" disabled={teamSettingsBusy}>{teamSettingsBusy ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </div>
        {teamImagePickerOpen && <div className="team-image-picker-backdrop" onClick={() => closeTeamImagePicker(false)}><section className="team-image-picker" role="dialog" aria-modal="true" aria-labelledby="team-image-picker-title" onClick={(event) => event.stopPropagation()}>
          <div className="team-settings-heading"><div><span className="eyebrow">TEAM IMAGE</span><h3 id="team-image-picker-title">Choose your team look</h3></div><button type="button" className="icon-control" aria-label="Close image picker" onClick={() => closeTeamImagePicker(false)}><X size={17} /></button></div>
          <div className="team-image-picker-options"><button type="button" className={teamImagePickerMode === 'upload' ? 'team-image-option-active' : ''} onClick={() => setTeamImagePickerMode('upload')}><Upload size={15} /> Upload your own image</button><button type="button" className={teamImagePickerMode === 'library' ? 'team-image-option-active' : ''} onClick={() => setTeamImagePickerMode('library')}><ImagePlus size={15} /> Choose from library</button></div>
          {teamImagePickerMode === 'upload' ? <div className="team-upload-preview">{teamSettingsDraft.imageFile ? <img src={teamSettingsDraft.imagePreviewUrl ?? ''} alt="Selected team image preview" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} /> : <img src={imagePreviewUrl} alt="Current team image preview" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} />}<label className="team-upload-button"><Upload size={15} /> Select image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => chooseTeamImage(event.target.files?.[0])} /></label><small>JPG, PNG, WebP, or GIF · up to 5 MB</small></div> : <div className="team-library-grid" role="group" aria-label="Stock helmet library">{TEAM_IMAGE_PICKER_LIBRARY.map((image) => {
            const selected = teamSettingsDraft.teamImagePath === image.path && !teamSettingsDraft.imageFile
            return <button type="button" key={image.path} className={`team-library-choice${selected ? ' team-library-choice-selected' : ''}`} aria-label={`Choose ${image.name} helmet`} aria-pressed={selected} onClick={() => setTeamSettingsDraft((draft) => draft ? { ...draft, teamImagePath: image.path, imageFile: null, imagePreviewUrl: null } : draft)}><img src={image.path} alt="" /><span>{image.name}</span></button>
          })}</div>}
          <div className="team-settings-actions"><button type="button" className="subtle-button" onClick={() => closeTeamImagePicker(false)}>Cancel</button><button type="button" className="button-primary" onClick={() => closeTeamImagePicker(true)}>{teamSettingsDraft.imageFile ? 'Use this image' : 'Done'}</button></div>
        </section></div>}
      </section>
    </div>
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setMessage('Invite link copied.')
    } catch (error) {
      setMessage(error instanceof Error ? `Could not copy invite link: ${error.message}` : 'Could not copy invite link.')
    }
  }

  const currentTurn = league ? getNextPickTeam(league) : 'you'
  const teamById = (id: string) => league?.teams.find((team) => team.id === id)
  const nextDraftDate = managedLeague?.league.nextDraftAt ?? league?.nextDraftAt
  const nextDraftLabel = nextDraftDate ? new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(nextDraftDate)) : 'Wednesday'

  function headerContent() {
    const title: Record<View, string> = {
      'league-home': 'League Home',
      matchups: 'Fantasycast',
      team: 'My Team',
      draft: 'Draft',
      players: 'Players',
      teams: 'Points Against',
      activity: 'Activity',
      transactions: 'Transactions',
      chat: 'League Chat',
      'league-history': 'League History / Playoffs',
      'league-settings': 'League Settings',
      'lm-tools': 'LM Tools',
      standings: 'Standings',
      'league-members': 'League Members',
      'league-rosters': 'League Rosters',
      'message-board': 'Message Board',
      'watch-list': 'Watch List',
      'draft-trends': 'Live Draft Trends',
      projections: 'Player Projections',
      'player-news': 'Player News',
      'opposing-team': 'Opposing Team',
    }
    const subtitle: Record<View, string> = {
      'league-home': 'Your league, weekly matchups, and season at a glance.',
      matchups: 'Your weekly head-to-head league matchup.',
      team: 'Set and manage your weekly defensive roster.',
      draft: 'Make your pick in the shared league snake draft.',
      players: 'Evaluate defensive players with relevant season and matchup stats.',
      teams: 'Compare defensive fantasy points allowed by NFL team and position group.',
      activity: 'League activity is not available yet.',
      transactions: 'Transactions and waivers are not available yet.',
      chat: 'League chat is not available yet.',
      'league-history': 'League history and playoff brackets are not available yet.',
      'league-settings': 'Review league configuration and commissioner options.',
      'lm-tools': 'Set fantasy points for each supported defensive stat.',
      standings: 'See every team’s record and points for the season.',
      'league-members': 'League managers and team membership.',
      'league-rosters': 'Browse every roster in your league.',
      'message-board': 'League conversation and updates.',
      'watch-list': 'Track defenders you may want to add.',
      'draft-trends': 'See the players managers are selecting most often.',
      projections: 'Compare player projections and expected production.',
      'player-news': 'Read current updates about NFL defenders.',
      'opposing-team': 'Review a manager’s roster for this week.',
    }
    const showWeek = view === 'league-home' || view === 'matchups' || view === 'team' || view === 'draft'
    return <header className="main-header">
      <div>
        <div className="eyebrow">FAMOUS · {managedLeague?.league.season ?? league?.season ?? new Date().getFullYear()} IDP SEASON</div>
        <h1>{title[view]}</h1>
        <p>{subtitle[view]}</p>
      </div>
      {showWeek && <div className="week-badge"><CalendarDays size={15} /><span>WEEK {String(managedLeague?.league.currentWeek ?? league?.week ?? 1).padStart(2, '0')}</span></div>}
    </header>
  }

  function managedRosterRows(member: ManagedMember): RosterEntry[] {
    return member.roster.map((entry) => ({ player: freshPlayer(entry.player), slot: entry.slot }))
  }

  function managedPickRows() {
    return managedLeague?.members.flatMap((member) => member.picks.map((pick) => ({
      ...pick,
      teamName: member.teamName,
      primaryColor: member.primaryColor,
      secondaryColor: member.secondaryColor,
    }))).sort((a, b) => a.number - b.number) ?? []
  }

  function renderManagedTeam() {
    if (!managedLeague) return <LoadingState label="Loading your league roster…" />
    if (!activeManagedMember) return <section className="panel league-empty-state" role="alert">
      <h2>Your team could not be found in this league.</h2>
      <p className="empty-copy">Reload the league details or choose another league.</p>
      <button className="button-primary" disabled={managedLeagueValidating} onClick={() => { void refreshManagedLeague() }}>{managedLeagueValidating ? 'Reloading…' : 'Reload team'} <ArrowRight size={15} /></button>
    </section>
    const formation = managedLeague.formation
    const customization = managedLeague.customization
    const activeRoster = managedRoster
    const yourTeam: MockTeam = { id: 'you', name: activeManagedMember.teamName, manager: activeManagedMember.displayName, roster: activeRoster, points: 0, primaryColor: customization.primaryColor, secondaryColor: customization.secondaryColor }
    const opponentTeam: MockTeam | null = activeManagedOpponent ? { id: 'opponent', name: activeManagedOpponent.teamName, manager: activeManagedOpponent.displayName, roster: managedOpponentRoster, points: 0, primaryColor: activeManagedOpponent.primaryColor, secondaryColor: activeManagedOpponent.secondaryColor } : null
    const action = (body: Record<string, unknown>) => managedAction(`/api/leagues/${managedLeague.league.id}/draft`, 'POST', body)
    const currentStreak = getCurrentMemberStreak(managedLeague.matchups, activeManagedMember.id)
    return <div className="screen-stack team-customized-screen" style={teamColorStyle(customization.primaryColor, customization.secondaryColor, customization.accentColor)}>
      <section className="panel team-summary-panel team-information-section">
        <div className="team-summary-bar"><span className="eyebrow">{managedLeague.league.name}</span>
          <div className="team-summary-actions">
            <button type="button" className="team-settings-trigger" disabled={Boolean(managedLeague.customizationWarning)} onClick={() => openTeamSettings()}><Pencil size={14} /> Edit team information</button>
            {managedLeague.currentMemberRole === 'commissioner' && <button type="button" className="danger-button" onClick={() => void deleteManagedLeague()} disabled={leagueBusy}><Trash2 size={14} /> {leagueBusy ? 'Deleting…' : 'Delete league'}</button>}
          </div>
        </div>
        <div className="team-summary-top">
          <button type="button" className="team-mark team-image-trigger" aria-label="Change team image" disabled={Boolean(managedLeague.customizationWarning)} onClick={() => openTeamSettings('image', true)}>
            <img src={getTeamImageUrl(customization.teamImagePath)} alt="" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} />
          </button>
          <h2>{activeManagedMember.teamName}</h2>
          {customization.tagline && <p className="team-tagline">{customization.tagline}</p>}
          <p className="team-summary-meta">{activeManagedMember.displayName} · Fantasy week {managedLeague.league.currentWeek} · {activeRoster.length} / {managedLeague.league.rosterLimit} rostered</p>
        </div>
        {managedLeague.customizationWarning && <div className="notice-banner" role="status"><Shield size={18} /><span><strong>Team editing is unavailable</strong><small>{managedLeague.customizationWarning}</small></span></div>}
        <div className="team-total-strip"><div><span>Season IDP points</span><strong>{formatNumber(teamScore(activeRoster))}</strong></div><div><span>W-L-T record</span><strong>{activeManagedMember.wins}-{activeManagedMember.losses}-{activeManagedMember.ties}</strong></div>{currentStreak && <div><span>Current streak</span><strong>{currentStreak}</strong></div>}<div><span>Weekly draft</span><strong>{managedLeague.league.draftStatus}</strong></div></div>
        <FaceOfTeamShowcase playerIds={customization.featuredPlayerIds} roster={activeRoster} onOpen={openProfile} />
      </section>
      <section className="panel team-formation-section">
        <MyTeamFormationVisual formation={formation} roster={activeRoster} primaryColor={customization.primaryColor} secondaryColor={customization.secondaryColor} accentColor={customization.accentColor} onChange={(nextFormation) => { void managedAction(`/api/leagues/${managedLeague.league.id}`, 'PATCH', { formation: nextFormation }) }} />
        <details className="team-context-details">
          <summary>Weekly league details · {nextDraftLabel}</summary>
          <div className="team-context-content">
            <div className="team-context-status"><span>Draft status</span><strong>{managedLeague.league.draftStatus}</strong><span>Week {managedLeague.league.currentWeek} · {managedLeague.league.teamLimit} manager limit</span><button type="button" className="text-action" onClick={() => setView('draft')}>Open draft room <ArrowRight size={14} /></button></div>
            {opponentTeam ? <MatchupComparison yourTeam={yourTeam} opponent={opponentTeam} formation={formation} onOpen={openProfile} /> : <p className="empty-copy">A matchup will appear when pairings are generated for this week.</p>}
          </div>
        </details>
      </section>
      <TeamRosterSection formation={formation} roster={activeRoster} rosterLimit={managedLeague.league.rosterLimit} onOpen={openProfile} onMove={(entry, slot) => { void action({ type: 'move', playerId: entry.player.id, slot }) }} onRelease={(entry) => { void action({ type: 'release', playerId: entry.player.id }) }} getMatchup={matchupForPlayer} displayStats={playerDisplayStats} />
      {renderTeamSettingsDialog()}
    </div>
  }

  function renderManagedDraft() {
    if (!managedLeague) return <LoadingState label="Loading your league draft…" />
    const members = managedLeague.members
    const pickRows = managedPickRows()
    const pickCount = pickRows.length
    const round = Math.floor(pickCount / members.length)
    const pickInRound = pickCount % members.length
    const onClockIndex = round % 2 === 0 ? pickInRound : members.length - pickInRound - 1
    const onClock = members[onClockIndex]
    const canPick = managedLeague.league.draftStatus === 'active' && onClock?.id === managedLeague.currentMemberId
    const available = draftPlayers.filter((player) => !draftedIds.has(player.id))
    const totalPicks = managedLeague.league.rosterLimit * members.length
    const currentWeekMatchups = managedLeague.matchups.filter((matchup) => matchup.week === managedLeague.league.currentWeek)
    const resultsFinalized = currentWeekMatchups.length > 0 && currentWeekMatchups.every((matchup) => matchup.isFinal)
    const currentNflWeekComplete = Boolean(playerData?.statsThroughWeek !== null && playerData?.statsThroughWeek !== undefined &&
      playerData.statsThroughWeek >= managedLeague.league.currentWeek &&
      (playerData.matchups.week === null || playerData.matchups.week > managedLeague.league.currentWeek))
    const start = () => managedAction(`/api/leagues/${managedLeague.league.id}/draft`, 'POST', { type: 'start' })
    const advance = () => managedAction(`/api/leagues/${managedLeague.league.id}/draft`, 'POST', { type: 'advance' })
    const makePick = (player: NflPlayer) => managedAction(`/api/leagues/${managedLeague.league.id}/draft`, 'POST', { type: 'pick', playerId: player.id })
    return <div className="screen-stack">
      <section className="panel draft-hero"><div className="draft-hero-copy"><span className="eyebrow">WEEK {String(managedLeague.league.currentWeek).padStart(2, '0')} · {members.length}-MANAGER SNAKE DRAFT</span><h2>{managedLeague.league.draftStatus === 'complete' ? 'This week’s draft is complete.' : managedLeague.league.draftStatus === 'active' ? canPick ? 'You’re on the clock.' : <><span className="team-on-clock" style={teamColorStyle(onClock?.primaryColor, onClock?.secondaryColor)}>{onClock?.teamName ?? 'Manager'}</span> is picking…</> : 'Fresh defensive rosters every week.'}</h2><p>{managedLeague.league.draftStatus === 'complete' ? resultsFinalized ? 'Weekly matchup results are final.' : 'Finalize this week’s results after NFL games are complete before advancing.' : `Up to ${managedLeague.league.rosterLimit} picks per manager · scheduled ${nextDraftLabel}`}</p>{managedLeague.league.draftStatus === 'scheduled' && managedLeague.currentMemberRole === 'commissioner' && <button className="button-primary" onClick={() => start()}>Start week {managedLeague.league.currentWeek} draft <ArrowRight size={15} /></button>}{managedLeague.league.draftStatus === 'complete' && managedLeague.currentMemberRole === 'commissioner' && !resultsFinalized && currentNflWeekComplete && <button className="button-primary" onClick={finalizeManagedResults}>Finalize week {managedLeague.league.currentWeek} results</button>}{managedLeague.league.draftStatus === 'complete' && resultsFinalized && managedLeague.currentMemberRole === 'commissioner' && managedLeague.league.currentWeek < 18 && <button className="button-primary" onClick={() => advance()}>Advance to next week <ArrowRight size={15} /></button>}</div><img className="draft-hero-mascot" src="/famous-pirate.png" alt="" /><div className="draft-progress-ring"><strong>{pickCount}<small> / {totalPicks}</small></strong><span>PICKS MADE</span></div></section>
      <div className="draft-team-strip">{members.map((member, index) => <article className={`panel draft-team-card ${onClock?.id === member.id && managedLeague.league.draftStatus === 'active' ? 'turn-active' : ''}`} key={member.id} style={teamColorStyle(member.primaryColor, member.secondaryColor)}><span className="team-label">{member.displayName}{member.role === 'commissioner' ? ' · COMMISSIONER' : ''}</span><TeamNameTag name={member.teamName} primaryColor={member.primaryColor} secondaryColor={member.secondaryColor} /><span>{member.roster.length} / {managedLeague.league.rosterLimit} defenders · {member.picks.length} picks{index === onClockIndex && managedLeague.league.draftStatus === 'active' ? ' · ON CLOCK' : ''}</span></article>)}</div>
      {message && <div className="inline-alert" role="alert">{message}</div>}
      <div className="draft-content-grid">
        {managedLeague.league.draftStatus === 'active' && <section className="panel draft-picks-panel"><div className="section-heading"><div><span className="eyebrow">DRAFT BOARD</span><h2>{canPick ? 'Available defenders' : `${onClock?.teamName ?? 'Manager'} has the pick`}</h2></div><span className="data-pill">ROUND {Math.min(managedLeague.league.rosterLimit, round + 1)} · PICK {pickCount + 1}</span></div>{canPick ? <><div className="player-filters draft-search-filter"><label className="search-field"><Search size={17} /><span className="sr-only">Search draft players</span><input value={query} onChange={(event) => { setQuery(event.target.value); setDraftLimit(24) }} placeholder="Search the draft pool" /></label><label className="filter-select"><span className="sr-only">Filter draft positions</span><select value={group} onChange={(event) => { setGroup(event.target.value); setDraftLimit(24) }}><option>All</option><option>DL</option><option>LB</option><option>DB</option></select><ChevronDown size={14} /></label><PlayerSortSelect value={sortBy} onChange={setSortBy} /></div>{available.length ? <PlayerStatTable players={available.slice(0, draftLimit)} onOpen={openProfile} onDraft={makePick} draftedIds={draftedIds} showDraftButton getMatchup={matchupForPlayer} positionRanks={positionRanks} displayStats={playerDisplayStats} /> : <p className="empty-copy">No available defenders match this search.</p>}</> : <p className="empty-copy">Waiting for the manager on the clock to make a pick. This board refreshes automatically.</p>}</section>}
        <section className="panel pick-history-panel"><div className="section-heading"><div><span className="eyebrow">PICK HISTORY</span><h2>Draft so far</h2></div><span className="data-pill">{pickCount} PICKS</span></div>{pickRows.length ? <div className="pick-history-list">{pickRows.slice().reverse().map((pick) => <button key={pick.number} className="pick-history-row" onClick={() => openProfile(freshPlayer(pick.player))}><span className="pick-number">{pick.round}.{String(pick.number).padStart(2, '0')}</span><PlayerPhoto player={freshPlayer(pick.player)} /><span className="pick-name"><strong>{freshPlayer(pick.player).name}</strong><small>{freshPlayer(pick.player).position} · {freshPlayer(pick.player).team}</small></span><TeamNameTag name={pick.teamName} primaryColor={pick.primaryColor} secondaryColor={pick.secondaryColor} /><ArrowRight size={14} /></button>)}</div> : <p className="empty-copy">Start the draft after inviting your managers to see selections here.</p>}</section>
      </div>
    </div>
  }

  function renderLeagueHome() {
    if (!demoMode && !activeLeagueId) return renderLeagueManager()
    if (!demoMode && !managedLeague) {
      if (managedLeagueError) return <section className="panel league-load-error" role="alert">
        <h2>League information could not load.</h2>
        <p>{managedLeagueError.message}</p>
        <button type="button" className="button-primary" disabled={managedLeagueValidating} onClick={() => { void refreshManagedLeague() }}>
          {managedLeagueValidating ? 'Reloading…' : 'Try again'} <ArrowRight size={15} />
        </button>
      </section>
      return <LoadingState label="Loading your league home…" />
    }
    const homeTeams: LeagueHomeTeam[] = demoMode
      ? localLeague.teams.map((team, index) => {
        const appearance = getDefaultLeagueTeamAppearance(index + 1)
        return ({
        id: team.id,
        displayName: team.manager,
        teamName: team.name,
        primaryColor: team.primaryColor ?? appearance.primaryColor,
        secondaryColor: team.secondaryColor ?? appearance.secondaryColor,
        teamImagePath: appearance.teamImagePath,
        wins: 0,
        losses: 0,
        ties: 0,
        pointsFor: team.points,
        pointsAgainst: 0,
        roster: team.roster,
      })})
      : (managedLeague?.members ?? []).map((member) => ({
        id: member.id,
        displayName: member.displayName,
        teamName: member.teamName,
        primaryColor: member.primaryColor,
        secondaryColor: member.secondaryColor,
        teamImagePath: member.teamImagePath,
        wins: member.wins,
        losses: member.losses,
        ties: member.ties,
        pointsFor: member.pointsFor,
        pointsAgainst: member.pointsAgainst,
        roster: member.roster.map((entry) => ({ player: freshPlayer(entry.player), slot: entry.slot })),
      }))
    const achievements = demoMode ? [] : buildLeagueAchievements({
      matchups: managedLeague?.matchups ?? [],
      rosters: managedLeague?.rosterHistory ?? [],
      members: homeTeams.map(({ id, teamName }) => ({ id, teamName })),
      players,
      scoring: managedLeague?.league.scoring,
    })
    const currentMemberId = demoMode ? 'you' : managedLeague?.currentMemberId ?? ''
    const rosteredPlayerIds = new Set(homeTeams.flatMap((team) => team.roster.map((entry) => entry.player.id)))
    const freeAgents = players.map((player) => ({ player, projection: projectedPlayerPoints(player) }))
      .filter((entry): entry is { player: NflPlayer; projection: number } => !rosteredPlayerIds.has(entry.player.id) && entry.projection !== null)
      .sort((left, right) => right.projection - left.projection)
      .slice(0, 3)
    const leagueName = demoMode ? 'The Sunday League' : managedLeague?.league.name ?? 'Your League'
    const season = demoMode ? localLeague.season : managedLeague?.league.season ?? new Date().getFullYear()
    const week = demoMode ? localLeague.week : managedLeague?.league.currentWeek ?? 1
    const teamLimit = demoMode ? 10 : managedLeague?.league.teamLimit ?? 10
    const chatError = homeChatError instanceof Error ? homeChatError.message : null

    return <LeagueHomeDashboard
      leagueName={leagueName}
      season={season}
      week={week}
      teamLimit={teamLimit}
      teams={homeTeams}
      currentMemberId={currentMemberId}
      achievements={achievements}
      freeAgents={freeAgents}
      articles={homeNewsData?.articles ?? []}
      articlesLoading={homeNewsLoading}
      articlesError={Boolean(homeNewsError)}
      chatMessages={demoMode ? previewHomeMessages : homeChatData?.messages ?? []}
      chatError={demoMode ? null : chatError}
      onSendMessage={sendHomeChatMessage}
      onOpenPlayer={openProfile}
      onNavigate={setView}
    />
  }

  function renderMatchups() {
    if (demoMode) {
      if (!league) return <LoadingState label="Loading preview matchup…" />
      const yourTeam = league.teams.find((team) => team.id === 'you')
      const opponentTeam = league.teams.find((team) => team.id === 'opponent')
      if (!yourTeam || !opponentTeam) return <p className="empty-copy">Preview matchup data is unavailable.</p>
      return <div className="screen-stack">
        <div className="matchup-preview-notice" role="status">Local preview data · estimates are clearly identified as projections.</div>
        <MatchupComparison yourTeam={yourTeam} opponent={opponentTeam} formation={league.formation ?? DEFAULT_FORMATION} onOpen={openProfile} />
      </div>
    }
    if (!activeLeagueId) return <section className="panel league-empty-state"><h2>Select or join a league to view Matchups.</h2><button className="button-primary" onClick={() => setView('league-home')}>Go to League Home</button></section>
    if (!managedLeague) return managedLeagueError
      ? <section className="panel league-load-error" role="alert"><h2>Matchups could not load.</h2><p>{managedLeagueError.message}</p><button className="button-primary" onClick={() => { void refreshManagedLeague() }}>Try again</button></section>
      : <LoadingState label="Loading league matchups…" />

    const currentWeek = managedLeague.league.currentWeek
    const availableWeeks = [...new Set([currentWeek, ...managedLeague.matchups.map((matchup) => matchup.week)])].sort((a, b) => b - a)
    const week = matchupWeek !== null && availableWeeks.includes(matchupWeek) ? matchupWeek : currentWeek
    const weekMatchups = managedLeague.matchups.filter((matchup) => matchup.week === week)
    const hasPersistedPriorWeeks = managedLeague.matchups.some((matchup) => matchup.week < currentWeek)

    return <div className="screen-stack">
      <section className="panel matchups-toolbar">
        <div><span className="eyebrow">LEAGUE SCHEDULE</span><h2>Week {week}</h2></div>
        {hasPersistedPriorWeeks && <button type="button" className="text-action" onClick={() => setView('league-history')}>League history <ArrowRight size={14} /></button>}
        <label className="matchup-week-select">Select week
          <select value={week} onChange={(event) => setMatchupWeek(Number(event.target.value))}>
            {availableWeeks.map((availableWeek) => <option key={availableWeek} value={availableWeek}>Week {availableWeek}{availableWeek === currentWeek ? ' · Current' : ''}</option>)}
          </select>
        </label>
      </section>
      {weekMatchups.length
        ? <div className="league-matchups-list">{weekMatchups.map((matchup) => {
          const home = managedLeague.members.find((member) => member.id === matchup.homeMemberId)
          const away = managedLeague.members.find((member) => member.id === matchup.awayMemberId)
          if (!home || !away) return null
          return <article className="panel league-matchup-card" key={matchup.id}>
            <div className="league-matchup-team">
              <TeamNameTag name={home.teamName} primaryColor={home.primaryColor} secondaryColor={home.secondaryColor} />
              <span>{home.displayName} · {home.wins}-{home.losses}-{home.ties}</span>
            </div>
            <strong className="league-matchup-points">{matchup.isFinal ? formatNumber(matchup.homePoints) : '—'}</strong>
            <span className="league-matchup-status">{matchup.isFinal ? 'Final' : 'Not final'}</span>
            <strong className="league-matchup-points">{matchup.isFinal ? formatNumber(matchup.awayPoints) : '—'}</strong>
            <div className="league-matchup-team league-matchup-team-away">
              <TeamNameTag name={away.teamName} primaryColor={away.primaryColor} secondaryColor={away.secondaryColor} />
              <span>{away.displayName} · {away.wins}-{away.losses}-{away.ties}</span>
            </div>
          </article>
        })}</div>
        : <section className="panel future-page-state"><span className="eyebrow">WEEK {week}</span><h2>No matchup results are available</h2><p>Matchups appear here when the league creates pairings for the selected week.</p></section>}
      <p className="data-source-note">This view shows persisted matchup totals only. Player-by-player historical lineup detail is not included.</p>
    </div>
  }

  function renderLeagueManager() {
    const selected = managedLeague
    const standings = selected ? sortLeagueHomeTeams(leagueTeamsWithVacancies()) : []
    const currentWeekMatchups = selected?.matchups.filter((matchup) => matchup.week === selected.league.currentWeek) ?? []
    const currentNflWeekComplete = Boolean(selected && playerData?.statsThroughWeek !== null && playerData?.statsThroughWeek !== undefined && playerData.statsThroughWeek >= selected.league.currentWeek && (playerData.matchups.week === null || playerData.matchups.week > selected.league.currentWeek))
    return <div className="screen-stack">
      {!directoryLoading && !directoryError && !directory?.leagues.length && <section className="panel league-creation-panel"><div className="section-heading"><div><span className="eyebrow">GET YOUR LEAGUE STARTED</span><h2>Create a league or join with an invite</h2></div></div><div className="league-entry-forms"><form onSubmit={createManagedLeague}><h3>Create a league</h3><label>League name<input required maxLength={80} value={newLeagueName} onChange={(event) => setNewLeagueName(event.target.value)} placeholder="Sunday IDP League" /></label><label>Your team name<input required maxLength={60} value={newTeamName} onChange={(event) => setNewTeamName(event.target.value)} placeholder="Gridiron Guardians" /></label><label>Managers<select value={newTeamLimit} onChange={(event) => setNewTeamLimit(event.target.value)}><option value="4">4 teams</option><option value="6">6 teams</option><option value="8">8 teams</option><option value="10">10 teams</option><option value="12">12 teams</option><option value="14">14 teams</option><option value="16">16 teams</option></select></label><button className="button-primary" disabled={leagueBusy}>Create league</button></form><form onSubmit={joinManagedLeague}><h3>Join a league</h3><label>Invite link or token<input required value={joinToken} onChange={(event) => setJoinToken(event.target.value)} placeholder="Paste your shareable invite link" /></label><label>Your team name<input required maxLength={60} value={joinTeamName} onChange={(event) => setJoinTeamName(event.target.value)} placeholder="Sunday Storm" /></label><button className="button-primary" disabled={leagueBusy}>Join league</button></form></div></section>}
      {message && <div className="inline-alert" role="alert">{message}</div>}
      {directoryError && <div className="inline-alert" role="alert">{directoryError.message}</div>}
      {(directory?.leagues.length ?? 0) > 0 && <section className="panel league-overview"><div className="section-heading"><div><span className="eyebrow">{(directory?.leagues.length ?? 0) > 1 ? 'SWITCH LEAGUES' : 'YOUR LEAGUE'}</span><h2>{(directory?.leagues.length ?? 0) > 1 ? 'Choose a league to view' : 'League home'}</h2></div>{directoryLoading && <span className="data-pill">SYNCING</span>}</div><div className="managed-league-list">{directory?.leagues.map((item) => <div className={`managed-league-option ${activeLeagueId === item.leagueId ? 'managed-league-option-active' : ''}`} key={item.leagueId}><button type="button" aria-pressed={activeLeagueId === item.leagueId} className="managed-league-option-select" onClick={() => { setSelectedLeagueId(item.leagueId); setInviteUrl('') }}><span><strong>{item.name}</strong><TeamNameTag name={`${item.teamName} · ${item.role}`} primaryColor={item.primaryColor} secondaryColor={item.secondaryColor} /></span><span>WEEK {item.currentWeek} · {item.draftStatus}</span><span>{activeLeagueId === item.leagueId ? 'CURRENT LEAGUE' : 'SWITCH TO LEAGUE'}</span></button>{item.role === 'commissioner' && <button type="button" className="danger-button managed-league-delete" aria-label={`Delete ${item.name}`} onClick={() => void deleteManagedLeague(item.leagueId, item.name)} disabled={leagueBusy}><Trash2 size={14} /> Delete</button>}</div>)}</div></section>}
      {selected && <section className="panel league-overview">
        <div className="league-overview-top"><div><span className="eyebrow">{selected.league.season} · WEEK {selected.league.currentWeek}</span><h2>{selected.league.name}</h2><p>{selected.members.length} / {selected.league.teamLimit} managers · weekly redraft · {selected.league.draftStatus}</p></div><div className="league-overview-actions">{selected.currentMemberRole === 'commissioner' && <><button className="button-primary" onClick={createInvite}><Users size={15} /> Create invite</button><button type="button" className="danger-button" onClick={() => void deleteManagedLeague()} disabled={leagueBusy}><Trash2 size={14} /> {leagueBusy ? 'Deleting…' : 'Delete league'}</button></>}</div></div>
        {inviteUrl && <div className="invite-link-panel"><input readOnly value={inviteUrl} aria-label="Shareable invite link" /><button className="subtle-button" onClick={copyInvite}>Copy link</button><small>Expires in 7 days. The link can be used until the league fills.</small></div>}
        <div className="league-rule-strip"><span><Users size={15} /> {selected.members.length} managers</span><span><ClipboardList size={15} /> {selected.league.rosterLimit} weekly picks</span><span><CalendarDays size={15} /> Wednesday redraft</span><span><Shield size={15} /> {selected.formation} lineup</span></div>
        <div className="managed-league-grid"><section><div className="section-heading"><div><span className="eyebrow">STANDINGS</span><h2>Season records</h2></div></div><div className="standings-table"><div className="standings-header"><span>TEAM</span><span>W-L-T</span><span>PF</span><span>PA</span></div>{standings.map((member, index) => <div className={`standings-row${member.isVacant ? ' standings-row-vacant' : ''}`} key={member.id}><span className="standings-team-name"><small>{index + 1}</small><TeamNameTag name={member.teamName} primaryColor={member.primaryColor} secondaryColor={member.secondaryColor} imagePath={member.teamImagePath} />{member.isVacant && <small>Open team</small>}</span><span>{member.isVacant ? '—' : `${member.wins}-${member.losses}-${member.ties}`}</span><span>{member.isVacant ? '—' : formatNumber(member.pointsFor)}</span><span>{member.isVacant ? '—' : formatNumber(member.pointsAgainst)}</span></div>)}</div></section>
          <section><div className="section-heading"><div><span className="eyebrow">SEASON</span><h2>Matchup schedule</h2></div>{selected.currentMemberRole === 'commissioner' && selected.league.draftStatus === 'complete' && currentWeekMatchups.length > 0 && currentWeekMatchups.some((matchup) => !matchup.isFinal) && currentNflWeekComplete && <button className="text-action" onClick={finalizeManagedResults}>Finalize week {selected.league.currentWeek}</button>}</div>{selected.matchups.length ? <div className="league-schedule-list">{selected.matchups.map((matchup) => { const home = selected.members.find((member) => member.id === matchup.homeMemberId); const away = selected.members.find((member) => member.id === matchup.awayMemberId); return <div className="league-schedule-row" key={matchup.id}><small>W{matchup.week}</small>{home ? <TeamNameTag name={home.teamName} primaryColor={home.primaryColor} secondaryColor={home.secondaryColor} /> : <span>Team</span>}<strong>{matchup.isFinal ? `${formatNumber(matchup.homePoints)} — ${formatNumber(matchup.awayPoints)}` : 'vs'}</strong>{away ? <TeamNameTag name={away.teamName} primaryColor={away.primaryColor} secondaryColor={away.secondaryColor} /> : <span>Team</span>}</div> })}</div> : <p className="empty-copy">Weekly matchups are generated when the commissioner starts the draft.</p>}</section></div>
        <section className="managed-rosters"><div className="section-heading"><div><span className="eyebrow">TEAMS</span><h2>League teams</h2></div></div>{standings.map((member) => <div className={`managed-member-row${member.isVacant ? ' managed-member-row-vacant' : ''}`} key={member.id}><span><TeamNameTag name={member.teamName} primaryColor={member.primaryColor} secondaryColor={member.secondaryColor} imagePath={member.teamImagePath} /><small>{member.isVacant ? 'Awaiting manager' : `${member.displayName}${selected.members.find((entry) => entry.id === member.id)?.role === 'commissioner' ? ' · Commissioner' : ''}`}</small></span><span>{member.isVacant ? 'Open' : `${member.roster.length} rostered`}</span><span>{member.isVacant ? '—' : `${member.wins}-${member.losses}-${member.ties}`}</span></div>)}</section>
      </section>}
      {managedLeagueError && !managedLeague && <section className="panel league-load-error" role="alert"><h2>League information couldn’t load.</h2><p>{managedLeagueError.message}</p><button type="button" className="button-primary" disabled={managedLeagueValidating} onClick={() => { void refreshManagedLeague() }}>{managedLeagueValidating ? 'Reloading…' : 'Try again'} <ArrowRight size={15} /></button></section>}
      {managedLeagueLoading && activeLeagueId && <LoadingState label="Loading league details…" />}
    </div>
  }

  function renderTeam() {
    if (!league) return <LoadingState label="Loading your roster…" />
    const formation = league.formation ?? DEFAULT_FORMATION
    const starterSlots = getStarterSlots(formation)
    const refreshedEntry = (entry: RosterEntry): RosterEntry => ({ ...entry, player: freshPlayer(entry.player) })
    const activeRoster = roster.map(refreshedEntry)
    const activeOpponentRoster = opponentRoster.map(refreshedEntry)
    const myTeam = teamById('you')
    return <div className="screen-stack team-customized-screen" style={teamColorStyle(localTeamCustomization.primaryColor, localTeamCustomization.secondaryColor, localTeamCustomization.accentColor)}>
      <section className="panel team-summary-panel team-information-section">
        <div className="team-summary-bar"><span className="eyebrow">YOUR MOCK FRANCHISE</span>
          <div className="team-summary-actions"><button type="button" className="team-settings-trigger" onClick={() => openTeamSettings()}><Pencil size={14} /> Edit team information</button></div>
        </div>
        <div className="team-summary-top">
          <button type="button" className="team-mark team-image-trigger" aria-label="Change team image" onClick={() => openTeamSettings('image', true)}><img src={getTeamImageUrl(localTeamCustomization.teamImagePath)} alt="" onError={(event) => { if (!event.currentTarget.src.endsWith('/team-helmet.svg')) event.currentTarget.src = '/team-helmet.svg' }} /></button>
          <h2>{myTeam?.name ?? 'Gridiron Guardians'}</h2>
          {localTeamCustomization.tagline && <p className="team-tagline">{localTeamCustomization.tagline}</p>}
          <p className="team-summary-meta">{myTeam?.manager ?? 'Manager'} · Fantasy week {league.week} · {roster.length} / {ROSTER_LIMIT} rostered</p>
        </div>
        <div className="team-total-strip"><div><span>Season IDP points</span><strong>{formatNumber(teamScore(activeRoster))}</strong></div><div><span>Starters filled</span><strong>{roster.filter((entry) => entry.slot).length} / {starterSlots.length}</strong></div><div><span>Weekly draft</span><strong>{league.draftStatus}</strong></div></div>
        <FaceOfTeamShowcase playerIds={localTeamCustomization.featuredPlayerIds} roster={activeRoster} onOpen={openProfile} />
      </section>
      <section className="panel team-formation-section">
        <MyTeamFormationVisual formation={formation} roster={activeRoster} primaryColor={localTeamCustomization.primaryColor} secondaryColor={localTeamCustomization.secondaryColor} accentColor={localTeamCustomization.accentColor} onChange={(nextFormation) => { void safely({ type: 'set-formation', formation: nextFormation }) }} />
        <details className="team-context-details">
          <summary>Weekly league details · {nextDraftLabel}</summary>
          <div className="team-context-content">
            <div className="team-context-status"><span>Draft status</span><strong>{league.draftStatus}</strong><span>Week {league.week} · Local preview</span><button type="button" className="text-action" onClick={() => setView('draft')}>Open draft room <ArrowRight size={14} /></button></div>
            <MatchupComparison yourTeam={{ ...teamById('you')!, roster: activeRoster, primaryColor: localTeamCustomization.primaryColor, secondaryColor: localTeamCustomization.secondaryColor }} opponent={{ ...teamById('opponent')!, roster: activeOpponentRoster }} formation={formation} onOpen={openProfile} />
          </div>
        </details>
      </section>
      <TeamRosterSection formation={formation} roster={activeRoster} rosterLimit={ROSTER_LIMIT} onOpen={openProfile} onMove={(entry, slot) => { void safely({ type: 'move-player', playerId: entry.player.id, slot }) }} onRelease={(entry) => { void safely({ type: 'release-player', playerId: entry.player.id }) }} getMatchup={matchupForPlayer} displayStats={playerDisplayStats} />
      {renderTeamSettingsDialog()}
    </div>
  }

  function renderDraft() {
    if (!league) return <LoadingState label="Loading weekly draft…" />
    const active = league.draftStatus === 'active'
    const completed = league.draftStatus === 'complete'
    const canPick = active && currentTurn === 'you'
    return <div className="screen-stack">
      <section className="panel draft-hero">
        <div className="draft-hero-copy">
          <span className="eyebrow">WEEK {String(league.week).padStart(2, '0')} · SNAKE DRAFT</span>
          <h2>{completed ? 'This week’s roster is set.' : active ? canPick ? 'You’re on the clock.' : 'Sunday Storm is picking…' : 'A new defensive unit, every week.'}</h2>
          <p>{completed ? 'Advance to the next NFL week to reset both rosters and open a fresh player pool.' : `Two mock managers · ${ROSTER_LIMIT} rounds · next scheduled ${nextDraftLabel}`}</p>
          {!active && !completed && <button className="button-primary" onClick={() => safely({ type: 'start-draft' })}>Start week {league.week} draft <ArrowRight size={15} /></button>}
          {completed && league.week < 18 && <button className="button-primary" onClick={() => safely({ type: 'next-week' })}>Start next week <ArrowRight size={15} /></button>}
        </div>
        <img className="draft-hero-mascot" src="/famous-pirate.png" alt="" />
        <div className="draft-progress-ring"><strong>{league.picks.length}<small> / {ROSTER_LIMIT * 2}</small></strong><span>PICKS MADE</span></div>
      </section>
      <div className="draft-team-strip">{league.teams.map((team) => <article className={`panel draft-team-card ${currentTurn === team.id && active ? 'turn-active' : ''}`} key={team.id} style={teamColorStyle(team.primaryColor, team.secondaryColor)}>
        <span className="team-label">{team.manager}</span>
        <TeamNameTag name={team.name} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} />
        <span>{team.roster.length} / {ROSTER_LIMIT} defenders · {formatNumber(teamScore(team.roster.map((entry) => ({ ...entry, player: freshPlayer(entry.player) }))))} season IDP pts</span>
      </article>)}</div>
      {message && <div className="inline-alert" role="alert">{message}</div>}
      <div className="draft-content-grid">
        {active && <section className="panel draft-picks-panel">
          <div className="section-heading"><div><span className="eyebrow">DRAFT BOARD</span><h2>{canPick ? 'Available defenders' : 'Opponent pick in progress'}</h2></div><span className="data-pill">ROUND {Math.min(ROSTER_LIMIT, Math.ceil((league.picks.length + 1) / 2))} · PICK {league.picks.length + 1}</span></div>
          {canPick ? <>
            <div className="player-filters draft-search-filter">
              <label className="search-field"><Search size={17} /><span className="sr-only">Search draft players</span><input value={query} onChange={(event) => { setQuery(event.target.value); setDraftLimit(24) }} placeholder="Search the draft pool" /></label>
              <label className="filter-select"><span className="sr-only">Filter draft positions</span><select value={group} onChange={(event) => { setGroup(event.target.value); setDraftLimit(24) }}><option>All</option><option>DL</option><option>LB</option><option>DB</option></select><ChevronDown size={14} /></label>
              <PlayerSortSelect value={sortBy} onChange={setSortBy} />
            </div>
            {playerData?.matchupError && <p className="matchup-data-warning">{playerData.matchupError}</p>}
            {draftPlayers.length ? <PlayerStatTable players={draftPlayers.slice(0, draftLimit)} onOpen={openProfile} onDraft={handlePick} draftedIds={draftedIds} showDraftButton getMatchup={matchupForPlayer} positionRanks={positionRanks} /> : <p className="empty-copy">No available defenders match this search.</p>}
            {draftPlayers.length > draftLimit && <button className="load-more-button" onClick={() => setDraftLimit((limit) => limit + 24)}>Load {Math.min(24, draftPlayers.length - draftLimit)} more defenders</button>}
          </> : <div className="opponent-turn"><span className="loading-pulse" /> The auto manager will make its pick after your selection.</div>}
        </section>}
        <section className="panel pick-history-panel">
          <div className="section-heading"><div><span className="eyebrow">PICK HISTORY</span><h2>Draft so far</h2></div><span className="data-pill">{league.picks.length} PICKS</span></div>
          {league.picks.length ? <div className="pick-history-list">{league.picks.slice().reverse().map((pick) => {
            const player = playersById.get(pick.player.id) ?? pick.player
            const team = teamById(pick.teamId)
            return <button key={pick.number} className="pick-history-row" onClick={() => openProfile(player)}>
              <span className="pick-number">{pick.round}.{String(pick.number).padStart(2, '0')}</span><PlayerPhoto player={player} />
              <span className="pick-name"><strong>{player.name}</strong><small>{player.position} · {player.team}</small></span>
              {team && <TeamNameTag name={team.name} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} />}<ArrowRight size={14} />
            </button>
          })}</div> : <p className="empty-copy">Start the draft to see each selection here. The first pick belongs to Gridiron Guardians.</p>}
        </section>
      </div>
      {message && <div className="inline-alert" role="alert">{message}</div>}
    </div>
  }

  function renderPlayers() {
    const positions = [...new Set(players.map((player) => player.position))].sort()
    const teams = [...new Set(players.map((player) => getNflTeam(player.team)?.abbreviation ?? player.team))]
      .sort((a, b) => (getNflTeam(a)?.name ?? a).localeCompare(getNflTeam(b)?.name ?? b))
    const injuryStatuses = [...new Set(players.map((player) => player.injuryStatus).filter(Boolean))].sort()
    const hasPlayerFilters = Boolean(query || group !== 'All' || position !== 'All' || teamFilter !== 'All' || injuryFilter !== 'All' || rosterFilter !== 'All')
    const coreStatKeys: (keyof DefensiveStats)[] = ['tackles', 'sacks', 'tacklesForLoss', 'quarterbackHits', 'interceptions', 'passesDefended', 'forcedFumbles', 'fumblesRecovered', 'defensiveTouchdowns']
    const coreStats = coreStatKeys.map((key) => STAT_LABELS.find((stat) => stat.key === key)).filter((stat): stat is (typeof STAT_LABELS)[number] => Boolean(stat)).map(({ key, short }) => ({
      key,
      short,
      points: IDP_SCORING_RULES.find((rule) => rule.key === key)?.points,
    }))
    const allStats = STAT_LABELS.filter(({ key }) => key !== 'games').map(({ key, short }) => ({
      key,
      short,
      points: IDP_SCORING_RULES.find((rule) => rule.key === key)?.points,
    }))
    const filterFields = <>
      <label className="filter-select"><span className="sr-only">Position group</span><select value={group} onChange={(event) => { setGroup(event.target.value); setPlayerLimit(60) }}><option value="All">All groups</option><option>DL</option><option>LB</option><option>DB</option></select><ChevronDown size={14} /></label>
      <label className="filter-select"><span className="sr-only">Position</span><select value={position} onChange={(event) => { setPosition(event.target.value); setPlayerLimit(60) }}><option value="All">All positions</option>{positions.map((playerPosition) => <option key={playerPosition}>{playerPosition}</option>)}</select><ChevronDown size={14} /></label>
      <label className="filter-select"><span className="sr-only">NFL team</span><select value={teamFilter} onChange={(event) => { setTeamFilter(event.target.value); setPlayerLimit(60) }}><option value="All">All teams</option>{teams.map((team) => <option key={team} value={team}>{getNflTeam(team)?.name ?? team}</option>)}</select><ChevronDown size={14} /></label>
      <label className="filter-select"><span className="sr-only">Injury status</span><select value={injuryFilter} onChange={(event) => { setInjuryFilter(event.target.value); setPlayerLimit(60) }}><option value="All">Any injury status</option>{injuryStatuses.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={14} /></label>
      <label className="filter-select"><span className="sr-only">Draft status</span><select value={rosterFilter} onChange={(event) => { setRosterFilter(event.target.value); setPlayerLimit(60) }}><option value="All">All players</option><option value="Available">Undrafted</option><option value="Drafted">Drafted</option></select><ChevronDown size={14} /></label>
    </>
    const sortLabel = sortBy === 'pointsPerGame' ? 'IDP points / game'
      : sortBy === 'points' ? 'season IDP points'
        : sortBy === 'matchup' ? 'matchup points allowed'
          : sortBy === 'rank' ? 'position rank'
            : sortBy === 'group' ? 'position group'
            : STAT_LABELS.find(({ key }) => key === sortBy)?.label ?? sortBy
    return <div className="screen-stack">
      <div className="player-filters player-directory-filters">
        <label className="search-field"><Search size={17} /><span className="sr-only">Search defenders</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPlayerLimit(60); setDraftLimit(24) }} placeholder="Search player, team, position, college…" /></label>
        <div className="player-desktop-filters">{filterFields}<PlayerSortSelect value={sortBy} onChange={changeSort} /></div>
        <button type="button" className="player-filter-trigger" onClick={() => setPlayerFilterSheetOpen(true)}><Settings2 size={16} /> Filters{hasPlayerFilters ? ` · ${[group !== 'All', position !== 'All', teamFilter !== 'All', injuryFilter !== 'All', rosterFilter !== 'All'].filter(Boolean).length}` : ''}</button>
        {hasPlayerFilters && <button type="button" className="clear-player-filters" onClick={() => { setQuery(''); setGroup('All'); setPosition('All'); setTeamFilter('All'); setInjuryFilter('All'); setRosterFilter('All'); setPlayerLimit(60) }}>Clear filters</button>}
      </div>
      <div className="player-table-mode" role="group" aria-label="Player table mode">
        <button type="button" className={playerTableMode === 'core' ? 'active' : ''} aria-pressed={playerTableMode === 'core'} onClick={() => setPlayerTableMode('core')}>Core Stats</button>
        <button type="button" className={playerTableMode === 'all' ? 'active' : ''} aria-pressed={playerTableMode === 'all'} onClick={() => setPlayerTableMode('all')}>All Stats</button>
      </div>
      {playerFilterSheetOpen && <div className="player-filter-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPlayerFilterSheetOpen(false) }}>
        <section className="player-filter-sheet" role="dialog" aria-modal="true" aria-labelledby="player-filter-title">
          <div className="more-navigation-heading"><h2 id="player-filter-title">Filter defenders</h2><button type="button" className="icon-control" onClick={() => setPlayerFilterSheetOpen(false)} aria-label="Close player filters"><X size={18} /></button></div>
          <div className="player-filter-fields">{filterFields}<PlayerSortSelect value={sortBy} onChange={changeSort} /></div>
          <div className="player-filter-actions">{hasPlayerFilters && <button type="button" className="subtle-button" onClick={() => { setQuery(''); setGroup('All'); setPosition('All'); setTeamFilter('All'); setInjuryFilter('All'); setRosterFilter('All'); setPlayerLimit(60) }}>Clear all</button>}<button type="button" className="button-primary" onClick={() => setPlayerFilterSheetOpen(false)}>Show {filteredPlayers.length} defenders</button></div>
        </section>
      </div>}
      <div className="data-source-banner"><Activity size={15} /><span>{playerData ? `${playerData.season} season · ${playerData.statsThrough}` : 'NFL player and defensive-stat directory'}</span><span className="matchup-legend">Click any column heading to sort · projections are not provided by the current data feed</span></div>
      {playerError
        ? <div className="inline-alert" role="alert">{playerError.message}. Try reloading the player list.</div>
        : playersLoading
          ? <LoadingState label="Loading NFL player roster and stats…" />
          : <>
            {playerData?.statsError && <p className="matchup-data-warning">Player totals and game logs may be incomplete: {playerData.statsError}</p>}
            {playerData?.matchupError && <p className="matchup-data-warning">{playerData.matchupError}</p>}
            <section className="panel player-table-panel">
              <div className="section-heading"><div><span className="eyebrow">DEFENSIVE PLAYER POOL</span><h2>{filteredPlayers.length.toLocaleString()} defenders</h2></div><span className="data-pill">SORTED BY {sortLabel} · {sortDirection === 'asc' ? 'ASC' : 'DESC'}</span></div>
              <div className="player-wide-view">
                {filteredPlayers.length
                  ? <><div className="player-scroll-affordance">Scroll horizontally to view player stats</div><PlayerStatTable players={filteredPlayers.slice(0, playerLimit)} onOpen={openProfile} draftedIds={draftedIds} getMatchup={matchupForPlayer} positionRanks={positionRanks} displayStats={playerTableMode === 'core' ? coreStats : allStats} sortBy={sortBy} sortDirection={sortDirection} onSort={changeSort} directoryMode={playerTableMode} /></>
                  : <p className="empty-copy">No defensive players match these filters.</p>}
              </div>
              {filteredPlayers.length ? <div className="player-mobile-cards">
                {filteredPlayers.slice(0, playerLimit).map((player) => {
                  const rank = positionRanks.get(player.id)
                  const matchup = matchupForPlayer(player)
                  const rating = matchup?.pointsAllowed[player.group]
                  return <article className="player-mobile-card" key={player.id}>
                    <PlayerPhoto player={player} />
                    <div className="player-mobile-identity"><strong>{player.name}</strong><span>{getNflTeam(player.team)?.name ?? player.team} · {player.position} · {player.group}</span><small className={player.injuryStatus === 'Healthy' ? 'healthy' : ''}>{player.injuryStatus}</small></div>
                    <div className="player-mobile-metrics"><strong>{formatNumber(points(player.stats))} FPTS</strong><span>{rank ? `#${rank.rank}/${rank.total}` : 'Rank —'}</span><small>{matchup?.isBye ? `Bye · W${matchup.week}` : matchup?.opponent ? `${matchup.home ? 'vs' : '@'} ${getNflTeam(matchup.opponent)?.abbreviation ?? matchup.opponent}${rating?.pointsAllowedPerGame != null ? ` · ${formatNumber(rating.pointsAllowedPerGame)} FPA/G` : ''}` : 'Matchup unavailable'}</small></div>
                    <button type="button" className="text-action" onClick={() => openProfile(player)}>Open profile <ArrowRight size={14} /></button>
                  </article>
                })}
              </div> : <p className="empty-copy player-mobile-cards">No defensive players match these filters.</p>}
            </section>
          </>}
      {filteredPlayers.length > playerLimit && <button className="load-more-button" onClick={() => setPlayerLimit((limit) => limit + 60)}>Load {Math.min(60, filteredPlayers.length - playerLimit)} more defenders</button>}
    </div>
  }

  function renderLeague() {
    if (!league) return <LoadingState label="Loading league standings…" />
    return <div className="screen-stack"><section className="panel league-overview"><div className="league-overview-top"><div><span className="eyebrow">LOCAL PREVIEW LEAGUE</span><h2>Famous Weekly IDP</h2><p>Two-team head-to-head · 2026 season · Wednesday snake draft</p></div><span className="league-state-chip"><span /> {league.draftStatus}</span></div><div className="league-pairing">{league.teams.map((team, index) => <article className="league-team-card" key={team.id} style={teamColorStyle(team.primaryColor, team.secondaryColor)}><div className="league-team-icon" style={teamColorStyle(team.primaryColor, team.secondaryColor)}>{index === 0 ? 'GG' : 'SS'}</div><span className="eyebrow">{team.manager}</span><TeamNameTag name={team.name} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} /><strong>{formatNumber(teamScore(team.roster.map((entry) => ({ ...entry, player: freshPlayer(entry.player) }))))} <small>IDP PTS</small></strong><span>{team.roster.length} players rostered</span></article>)}</div><div className="league-rule-strip"><span><Users size={15} /> 2 managers</span><span><ClipboardList size={15} /> 14 picks each</span><span><CalendarDays size={15} /> Every Wednesday</span></div></section>
    <section className="panel league-rosters-panel"><div className="section-heading"><div><span className="eyebrow">ROSTER COMPARISON</span><h2>League rosters</h2></div><button className="text-action" onClick={() => setView('team')}>Manage mine <ArrowRight size={14} /></button></div>{league.teams.map((team) => <div className="opponent-roster-block" key={team.id} style={teamColorStyle(team.primaryColor, team.secondaryColor)}><div className="opponent-heading"><TeamNameTag name={team.name} primaryColor={team.primaryColor} secondaryColor={team.secondaryColor} /><span>{team.roster.length} players · {formatNumber(teamScore(team.roster.map((entry) => ({ ...entry, player: freshPlayer(entry.player) }))))} pts</span></div>{team.roster.length ? team.roster.map((entry) => { const fresh = { ...entry, player: freshPlayer(entry.player) }; return <RosterEntryCard key={entry.player.id} entry={fresh} teamId={team.id} onOpen={openProfile} matchup={matchupForPlayer(fresh.player)} matchupError={playerMatchupError} statsError={playerData?.statsError ?? null} /> }) : <p className="empty-copy">No defenders drafted yet.</p>}</div>)}</section><button className="reset-demo-button" onClick={() => safely({ type: 'reset' })}>Reset local preview league</button></div>
  }

  function renderLeagueSettings() {
    const sectionCopy: Record<LeagueSettingsSection, { eyebrow: string; title: string; description: string }> = {
      general: { eyebrow: 'GENERAL', title: 'League information', description: 'League name and season settings are not available for editing yet.' },
      roster: { eyebrow: 'ROSTER & LINEUP', title: 'Roster and lineup rules', description: 'Roster limits and lineup configuration are not available for editing yet.' },
      scoring: { eyebrow: 'SCORING / LM TOOLS', title: 'Scoring settings', description: 'Manage the league scoring catalog and enabled player stats.' },
      commissioner: { eyebrow: 'COMMISSIONER', title: 'Commissioner controls', description: 'Commissioner tools are limited to current league and scoring controls.' },
    }
    const copy = sectionCopy[leagueSettingsSection]
    return <div className="screen-stack">
      <section className="panel league-settings-panel">
        <div className="section-heading"><div><span className="eyebrow">LEAGUE SETTINGS</span><h2>Configuration</h2></div></div>
        <div className="league-settings-tabs" role="tablist" aria-label="League settings sections">
          {([['general', 'General'], ['roster', 'Roster & Lineup'], ['scoring', 'Scoring/LM Tools'], ['commissioner', 'Commissioner']] as const).map(([id, label]) =>
            <button key={id} type="button" role="tab" aria-selected={leagueSettingsSection === id} className={leagueSettingsSection === id ? 'active' : ''} onClick={() => setLeagueSettingsSection(id)}>{label}</button>)}
        </div>
      </section>
      {leagueSettingsSection === 'scoring'
        ? renderCatalog()
        : <section className="panel future-page-state">
          <div className="future-page-icon"><Settings2 size={22} aria-hidden="true" /></div>
          <span className="eyebrow">{copy.eyebrow}</span>
          <h2>{copy.title}</h2>
          <p>{copy.description}</p>
          {leagueSettingsSection === 'commissioner' && <div className="settings-readonly-card"><strong>Not available yet</strong><span>Additional commissioner writes are read-only and have not been enabled.</span></div>}
        </section>}
    </div>
  }

  function renderCatalog() {
    if (demoMode) {
      const availableStats = defensiveStatCatalog.filter((stat) => stat.availability === 'AVAILABLE')
      const unavailableStats = defensiveStatCatalog.filter((stat) => stat.availability !== 'AVAILABLE')
      const renderPreviewRows = (stats: typeof defensiveStatCatalog) => stats.map((stat) =>
        <div className={`scoring-edit-row ${stat.availability === 'AVAILABLE' ? '' : 'scoring-edit-row-unavailable'}`} key={stat.id}>
          <span>{stat.name}{stat.availability !== 'AVAILABLE' && <small className="stat-availability-note">{stat.availability === 'UNVERIFIED' ? 'NOT VERIFIED' : 'NOT CURRENTLY AVAILABLE'}</small>}</span>
          <span className="scoring-display-state">{stat.availability === 'AVAILABLE' ? 'AVAILABLE' : stat.availability}</span>
          <input aria-label={`${stat.name} fantasy points`} type="number" min="-100" max="100" step="0.1" inputMode="decimal" value={previewScoringValues[stat.id] ?? '0'} disabled={stat.availability !== 'AVAILABLE'} onChange={(event) => setPreviewScoringValues((values) => ({ ...values, [stat.id]: event.target.value }))} />
        </div>,
      )

      return <div className="screen-stack"><section className="panel lm-tools-intro"><div><span className="eyebrow">LOCAL PREVIEW · LEAGUE MANAGER</span><h2>Scoring settings</h2><p>Adjust the scoring catalog while building the app. These preview values are temporary and do not affect shared league results.</p></div></section><section className="panel lm-stat-section"><h3>Currently Available Stats</h3><div className="scoring-edit-header"><span>STAT</span><span>AVAILABILITY</span><span>FANTASY POINTS</span></div>{renderPreviewRows(availableStats)}</section><section className="panel lm-stat-section lm-unavailable-section"><h3>Currently Unavailable Stats</h3><div className="scoring-edit-header"><span>STAT</span><span>AVAILABILITY</span><span>FANTASY POINTS</span></div>{renderPreviewRows(unavailableStats)}</section></div>
    }

    if (!managedLeague) return <div className="screen-stack">
      <section className="panel lm-tools-intro"><div><span className="eyebrow">LEAGUE MANAGER</span><h2>Scoring settings</h2><p>Configure the tracked IDP stats used to finalize weekly matchup results. Negative values are available for penalties.</p></div></section>
      {message && <div className="inline-alert" role="alert">{message}</div>}
      <section className="panel"><p className="empty-copy">Create or select a league to manage its scoring settings.</p></section>
    </div>

    const availableStats = SCORING_STATS.filter((stat) => stat.availability === 'AVAILABLE')
    const unavailableStats = SCORING_STATS.filter((stat) => stat.availability !== 'AVAILABLE')
    const leagueId = managedLeague.league.id
    const canEdit = managedLeague.currentMemberRole === 'commissioner'
    const renderManagedRows = (stats: readonly IdpScoringRule[], currentLeagueId = leagueId, commissionerCanEdit = canEdit) => stats.map(({ key, label, category, availability }) => {
      const isAvailable = availability === 'AVAILABLE'
      const enabled = enabledPlayerStatKeys.includes(key)
      return <div className={`scoring-edit-row ${isAvailable ? '' : 'scoring-edit-row-unavailable'}`} key={key}>
        <span>{category} · {label}{!isAvailable && <small className="stat-availability-note">{availability === 'UNVERIFIED' ? 'NOT VERIFIED' : 'NOT CURRENTLY AVAILABLE'}</small>}</span>
        {isAvailable
          ? <label className="scoring-display-toggle"><input type="checkbox" checked={enabled} disabled={!commissionerCanEdit} onChange={(event) => {
            const nextEnabled = new Set(enabledPlayerStatKeys)
            if (event.target.checked) nextEnabled.add(key)
            else nextEnabled.delete(key)
            setScoringDraft({ leagueId: currentLeagueId, values: scoringValues, enabledStatKeys: [...nextEnabled] })
          }} /><span className="sr-only">Include {label} in league scoring and player rows</span><small>{enabled ? 'INCLUDED' : 'EXCLUDED'}</small></label>
          : <span className="scoring-display-state">{availability}</span>}
        <input aria-label={`${label} fantasy points`} type="number" min="-100" max="100" step="0.1" inputMode="decimal" value={scoringValues[key]} disabled={!isAvailable || !commissionerCanEdit} onChange={(event) => setScoringDraft({ leagueId: currentLeagueId, values: { ...scoringValues, [key]: event.target.value }, enabledStatKeys: enabledPlayerStatKeys })} />
      </div>
    })

    return <div className="screen-stack"><section className="panel lm-tools-intro"><div><span className="eyebrow">LEAGUE MANAGER</span><h2>Scoring settings</h2><p>Configure the tracked IDP stats used to finalize weekly matchup results. Negative values are available for penalties.</p></div></section>{message && <div className="inline-alert" role="alert">{message}</div>}{!managedLeague && <section className="panel"><p className="empty-copy">Create or select a league to manage its scoring settings.</p></section>}{managedLeague && <><section className="panel lm-stat-section"><h3>Currently Available Stats</h3><div className="scoring-edit-header"><span>TRACKED PLAYER STAT</span><span>SCORING & PLAYER ROW</span><span>FANTASY POINTS</span></div>{renderManagedRows(availableStats, managedLeague.league.id, managedLeague.currentMemberRole === 'commissioner')}</section><section className="panel lm-stat-section lm-unavailable-section"><h3>Currently Unavailable Stats</h3><div className="scoring-edit-header"><span>TRACKED PLAYER STAT</span><span>AVAILABILITY</span><span>FANTASY POINTS</span></div>{renderManagedRows(unavailableStats, managedLeague.league.id, managedLeague.currentMemberRole === 'commissioner')}</section>{managedLeague.currentMemberRole === 'commissioner' && <button className="button-primary" onClick={saveManagedScoring}>Save scoring settings</button>}<p className="data-source-note">Unavailable and unverified scoring values are retained and cannot be edited until their data is supported. Player rows show available stats enabled for this league.</p></>}</div>
  }

  function renderTeams() {
    return <div className="screen-stack"><section className="panel teams-intro"><span className="eyebrow">NFL DIRECTORY</span><h2>Team schedules & IDP matchup strength</h2><p>Upcoming opponents and position-specific defensive fantasy points allowed, calculated from completed regular-season games.</p></section>{playerData?.matchupError && <p className="matchup-data-warning">{playerData.matchupError}</p>}{playerData?.statsError && <p className="matchup-data-warning">Position rankings unavailable: {playerData.statsError}</p>}<div className="nfl-team-grid">{NFL_TEAMS.map((team) => {
      const matchup = playerData?.matchups.teams[team.abbreviation]
      return <article className="panel nfl-team-card" key={team.abbreviation}><span className="nfl-team-logo"><img src={team.logo} alt={`${team.name} logo`} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none' }} /></span><strong>{team.name}</strong><span>{team.abbreviation}</span><div className="nfl-team-nextgame">{matchup?.isBye ? `WEEK ${matchup.week} · BYE` : matchup?.opponent ? `WEEK ${matchup.week} · ${matchup.home ? 'VS' : '@'} ${getNflTeam(matchup.opponent)?.abbreviation ?? matchup.opponent}` : 'UPCOMING GAME N/A'}</div>{matchup?.opponent && <div className="nfl-team-ratings">{(['DL', 'LB', 'DB'] as const).map((positionGroup) => {
        const rating = matchup.pointsAllowed[positionGroup]
        return <span key={positionGroup}><b>{positionGroup}</b>{rating?.pointsAllowedPerGame === null || !rating ? '—' : `${formatNumber(rating.pointsAllowedPerGame)} #${rating.rank}`}</span>
      })}</div>}</article>
    })}</div><p className="matchup-source-note">Team ratings show the upcoming opponent’s fantasy points allowed per game to opposing IDP position groups. Rank 1 allows the fewest points; sample games shown in player profiles.</p></div>
  }

  function leagueNavigationTeams(): LeagueHomeTeam[] {
    if (demoMode) return (league?.teams ?? []).map((team, index) => {
      const appearance = getDefaultLeagueTeamAppearance(index + 1)
      return ({
      id: team.id,
      displayName: team.manager,
      teamName: team.name,
      primaryColor: team.primaryColor ?? appearance.primaryColor,
      secondaryColor: team.secondaryColor ?? appearance.secondaryColor,
      teamImagePath: appearance.teamImagePath,
      wins: 0,
      losses: 0,
      ties: 0,
      pointsFor: team.points,
      pointsAgainst: 0,
      roster: team.roster.map((entry) => ({ ...entry, player: freshPlayer(entry.player) })),
    })})
    return (managedLeague?.members ?? []).map((member) => ({
      id: member.id,
      displayName: member.displayName,
      teamName: member.teamName,
      primaryColor: member.primaryColor,
      secondaryColor: member.secondaryColor,
      teamImagePath: member.teamImagePath,
      wins: member.wins,
      losses: member.losses,
      ties: member.ties,
      pointsFor: member.pointsFor,
      pointsAgainst: member.pointsAgainst,
      roster: managedRosterRows(member),
    }))
  }

  function leagueTeamLimit() {
    return demoMode ? 10 : managedLeague?.league.teamLimit ?? leagueNavigationTeams().length
  }

  function leagueTeamsWithVacancies() {
    return addVacantLeagueTeams(leagueNavigationTeams(), leagueTeamLimit())
  }

  function renderStandings() {
    if (!demoMode && !managedLeague) return activeLeagueId ? <LoadingState label="Loading league standings…" /> : renderLeagueManager()
    const standings = sortLeagueHomeTeams(leagueTeamsWithVacancies())
    return <section className="panel navigation-destination-panel"><div className="section-heading"><div><span className="eyebrow">LEAGUE TABLE</span><h2>Standings</h2></div><span className="data-pill">{managedLeague?.league.season ?? league?.season ?? new Date().getFullYear()} SEASON</span></div><div className="standings-table"><div className="standings-header"><span>TEAM</span><span>W-L-T</span><span>POINTS FOR</span><span>POINTS AGAINST</span></div>{standings.map((member, index) => <div className="standings-row" key={member.id}><span className="standings-team-name"><small>{index + 1}</small><TeamNameTag name={member.teamName} primaryColor={member.primaryColor} secondaryColor={member.secondaryColor} imagePath={member.teamImagePath ?? undefined} /><small>{member.displayName}</small></span><span>{member.wins}-{member.losses}-{member.ties}</span><span>{formatNumber(member.pointsFor)}</span><span>{formatNumber(member.pointsAgainst)}</span></div>)}</div></section>
  }

  function renderLeagueMembers() {
    if (!demoMode && !managedLeague) return activeLeagueId ? <LoadingState label="Loading league members…" /> : renderLeagueManager()
    const members = sortLeagueHomeTeams(leagueTeamsWithVacancies())
    return <section className="panel navigation-destination-panel"><div className="section-heading"><div><span className="eyebrow">LEAGUE DIRECTORY</span><h2>Members</h2></div><span className="data-pill">{members.length} TEAMS</span></div><div className="league-member-directory">{members.map((member) => <article className={`league-member-directory-row${member.isVacant ? ' league-member-directory-row-vacant' : ''}`} key={member.id}><TeamNameTag name={member.teamName} primaryColor={member.primaryColor} secondaryColor={member.secondaryColor} imagePath={member.teamImagePath ?? undefined} /><span><strong>{member.displayName}</strong><small>{member.isVacant ? 'Open team' : member.id === (demoMode ? 'you' : managedLeague?.currentMemberId) ? 'Your team' : 'League manager'}</small></span><strong>{member.isVacant ? '—' : `${member.wins}-${member.losses}-${member.ties}`}</strong></article>)}</div></section>
  }

  function renderLeagueRosters() {
    if (!demoMode && !managedLeague) return activeLeagueId ? <LoadingState label="Loading league rosters…" /> : renderLeagueManager()
    const members = sortLeagueHomeTeams(leagueTeamsWithVacancies())
    return <div className="screen-stack"><section className="panel navigation-destination-panel"><div className="section-heading"><div><span className="eyebrow">ROSTER COMPARISON</span><h2>League rosters</h2></div><button type="button" className="text-action" onClick={() => setView('team')}>Manage my team <ArrowRight size={14} /></button></div>{members.map((member) => <section className={`opponent-roster-block${member.isVacant ? ' opponent-roster-block-vacant' : ''}`} key={member.id} style={teamColorStyle(member.primaryColor, member.secondaryColor)}><div className="opponent-heading"><TeamNameTag name={member.teamName} primaryColor={member.primaryColor} secondaryColor={member.secondaryColor} imagePath={member.teamImagePath ?? undefined} /><span>{member.isVacant ? 'Awaiting manager' : `${member.displayName} · ${member.roster.length} players`}</span></div>{member.isVacant ? <p className="empty-copy">Roster opens when a manager joins.</p> : member.roster.length ? member.roster.map((entry) => <RosterEntryCard key={entry.player.id} entry={entry} teamId={member.id} onOpen={openProfile} matchup={matchupForPlayer(entry.player)} matchupError={playerMatchupError} statsError={playerData?.statsError ?? null} />) : <p className="empty-copy">No defenders drafted yet.</p>}</section>)}</section></div>
  }

  function renderMessageBoard() {
    if (!demoMode && !managedLeague) return activeLeagueId ? <LoadingState label="Loading the message board…" /> : renderLeagueManager()
    return <div className="screen-stack"><section className="panel navigation-destination-panel"><div className="section-heading"><div><span className="eyebrow">LEAGUE COMMUNICATION</span><h2>Message board</h2></div></div><LeagueHomeChat messages={demoMode ? previewHomeMessages : homeChatData?.messages ?? []} currentMemberId={demoMode ? 'you' : managedLeague?.currentMemberId ?? ''} error={demoMode ? null : homeChatError instanceof Error ? homeChatError.message : null} onSend={sendHomeChatMessage} /></section></div>
  }

  function renderOpposingTeam() {
    if (!demoMode && !managedLeague) return activeLeagueId ? <LoadingState label="Loading opposing teams…" /> : renderLeagueManager()
    const teams = leagueNavigationTeams()
    const currentTeamId = demoMode ? 'you' : managedLeague?.currentMemberId
    const opponents = teams.filter((member) => member.id !== currentTeamId)
    const selected = opponents.find((member) => member.id === selectedOpposingTeamId) ?? opponents[0]
    return selected ? <div className="screen-stack"><section className="panel navigation-destination-panel"><div className="section-heading"><div><span className="eyebrow">OPPOSING TEAM</span><h2>{selected.teamName}</h2><p>{selected.displayName} · {selected.wins}-{selected.losses}-{selected.ties}</p></div><label className="opposing-team-select"><span className="sr-only">Choose opposing team</span><select value={selected.id} onChange={(event) => setSelectedOpposingTeamId(event.target.value)}>{opponents.map((team) => <option key={team.id} value={team.id}>{team.teamName}</option>)}</select></label></div>{selected.roster.map((entry) => <RosterEntryCard key={entry.player.id} entry={entry} teamId={selected.id} onOpen={openProfile} matchup={matchupForPlayer(entry.player)} matchupError={playerMatchupError} statsError={playerData?.statsError ?? null} />)}</section></div> : <section className="panel future-page-state"><h2>No opposing teams yet</h2><p>Other team rosters appear after managers join your league.</p></section>
  }

  const leagueMenuItems: { label: string; view: View }[] = [
    { label: 'League Home', view: 'league-home' },
    { label: 'Settings', view: 'league-settings' },
    { label: 'Members', view: 'league-members' },
    { label: 'Rosters', view: 'league-rosters' },
    { label: 'Message Board', view: 'message-board' },
    { label: 'Transaction Counter', view: 'transactions' },
    { label: 'Recent Activity', view: 'activity' },
  ]
  const playerMenuItems: { label: string; view: View }[] = [
    { label: 'Add Players', view: 'players' },
    { label: 'Watch List', view: 'watch-list' },
    { label: 'Scoring Leaders', view: 'players' },
    { label: 'Live Draft Trends', view: 'draft-trends' },
    { label: 'Points Against', view: 'teams' },
    { label: 'Player News', view: 'player-news' },
    { label: 'Projections', view: 'projections' },
  ]
  const opposingTeamOptions = leagueNavigationTeams().filter((member) => member.id !== (demoMode ? 'you' : managedLeague?.currentMemberId))
  const leagueNavigationViews: View[] = ['league-home', 'league-settings', 'league-members', 'league-rosters', 'message-board', 'transactions', 'activity']
  const playerNavigationViews: View[] = ['players', 'watch-list', 'draft-trends', 'projections', 'player-news', 'teams']

  function navigateTo(nextView: View) {
    if (nextView === 'lm-tools') setLeagueSettingsSection('scoring')
    setOpenNavigationMenu(null)
    setView(nextView)
  }

  function navigateToScoringLeaders() {
    setSortBy('points')
    setSortDirection('desc')
    navigateTo('players')
  }

  function navigateToOpposingTeam(teamId: string) {
    setSelectedOpposingTeamId(teamId)
    navigateTo('opposing-team')
  }
  const futureViewCopy: Partial<Record<View, { eyebrow: string; title: string; description: string }>> = {
    matchups: {
      eyebrow: 'LEAGUE',
      title: 'Matchups are being organized',
      description: 'Weekly matchup pages are not available yet.',
    },
    activity: {
      eyebrow: 'LEAGUE ACTIVITY',
      title: 'Activity is not available yet',
      description: 'League activity is not available yet.',
    },
    transactions: {
      eyebrow: 'LEAGUE TRANSACTIONS',
      title: 'Transactions and waivers are not available yet',
      description: 'Transactions and waivers are not available yet.',
    },
    chat: {
      eyebrow: 'LEAGUE CHAT',
      title: 'Chat is not available yet',
      description: 'League chat is not available yet.',
    },
    'league-history': {
      eyebrow: 'LEAGUE HISTORY',
      title: 'History and playoffs are not available yet',
      description: 'League history and playoff brackets are not available yet.',
    },
    'watch-list': { eyebrow: 'PLAYERS', title: 'Watch list is coming soon', description: 'Save defenders here to keep them in view while you manage your roster.' },
    'draft-trends': { eyebrow: 'PLAYERS', title: 'Live draft trends are coming soon', description: 'See which defenders managers are selecting most often.' },
    projections: { eyebrow: 'PLAYERS', title: 'Player projections are coming soon', description: 'The current provider feed does not supply projections.' },
    'player-news': { eyebrow: 'PLAYERS', title: 'Player news is coming soon', description: 'Player-specific news is not available in the current data feed.' },
  }

  function renderFutureView(viewToRender: View) {
    const copy = futureViewCopy[viewToRender]
    if (!copy) return null
    return <section className="panel future-page-state">
      <div className="future-page-icon"><Clock3 size={22} aria-hidden="true" /></div>
      <span className="eyebrow">{copy.eyebrow}</span>
      <h2>{copy.title}</h2>
      <p>{copy.description}</p>
    </section>
  }

  function renderCurrentView() {
    if (view === 'team') {
      if (demoMode) return renderTeam()
      if (!activeLeagueId) return <section className="panel league-empty-state"><h2>Join or create a league to manage your team.</h2><button className="button-primary" onClick={() => setView('league-home')}>Go to League Home</button></section>
      if (managedLeague) return renderManagedTeam()
      if (managedLeagueError) return <section className="panel league-empty-state" role="alert">
        <h2>Your team could not be loaded.</h2>
        <p className="empty-copy">{managedLeagueError.message}</p>
        <button className="button-primary" disabled={managedLeagueValidating} onClick={() => { void refreshManagedLeague() }}>{managedLeagueValidating ? 'Retrying…' : 'Try again'} <ArrowRight size={15} /></button>
      </section>
      return <LoadingState label="Loading your roster…" />
    }
    if (view === 'draft') {
      if (demoMode) return renderDraft()
      return activeLeagueId ? managedLeague ? renderManagedDraft() : <LoadingState label="Loading your weekly draft…" /> : <section className="panel league-empty-state"><h2>Join or create a league before drafting.</h2><button className="button-primary" onClick={() => setView('league-home')}>Go to League Home</button></section>
    }
    if (view === 'players') return renderPlayers()
    if (view === 'league-home') return renderLeagueHome()
    if (view === 'matchups') return renderMatchups()
    if (view === 'teams') return renderTeams()
    if (view === 'standings') return renderStandings()
    if (view === 'league-members') return renderLeagueMembers()
    if (view === 'league-rosters') return renderLeagueRosters()
    if (view === 'message-board') return renderMessageBoard()
    if (view === 'opposing-team') return renderOpposingTeam()
    if (view === 'lm-tools') {
      return renderLeagueSettings()
    }
    if (view === 'league-settings') return renderLeagueSettings()
    return renderFutureView(view) ?? renderCatalog()
  }

  if (leagueError && !activeLeagueId) return <main className="app-error"><h1>League unavailable</h1><p>{leagueError.message}. Reload the page to try again.</p></main>

  return <main className="famous-app">
    <header className="top-navigation">
      <div className="brand-lockup"><img src="/famous-pirate.png" alt="Famous pirate mascot" /><span>FAMOUS<small>WEEKLY IDP</small></span></div>
      <div className="active-league-mark">
        <span className="active-league-mark-logo">F</span>
        <div className="active-league-switcher">
          <small>{demoMode ? 'PREVIEW MODE' : 'ACTIVE LEAGUE'}</small>
          <label>
            <span className="sr-only">Active league</span>
            <select
              ref={activeLeagueSelectRef}
              value={demoMode ? '' : activeLeagueId ?? ''}
              disabled={demoMode || !(directory?.leagues.length)}
              onChange={(event) => {
                setSelectedLeagueId(event.target.value || null)
                setInviteUrl('')
              }}
            >
              {demoMode
                ? <option value="">Local preview</option>
                : directory?.leagues.length
                  ? directory.leagues.map((item) => <option key={item.leagueId} value={item.leagueId}>{item.name}</option>)
                  : <option value="">No league selected</option>}
            </select>
          </label>
          {!demoMode && activeLeagueId && <button
            ref={manageLeaguesButtonRef}
            type="button"
            className="manage-leagues-trigger"
            onClick={() => setManageLeaguesOpen(true)}
            aria-haspopup="dialog"
          >Manage leagues</button>}
        </div>
      </div>
      <nav ref={navigationRef} className="primary-navigation" aria-label="Primary navigation">
        <button type="button" className={`nav-button ${view === 'team' ? 'nav-button-active' : ''}`} onClick={() => navigateTo('team')} aria-current={view === 'team' ? 'page' : undefined}>My Team</button>
        <div className="nav-dropdown">
          <button type="button" className={`nav-button nav-dropdown-trigger ${leagueNavigationViews.includes(view) ? 'nav-button-active' : ''}`} aria-expanded={openNavigationMenu === 'league'} aria-haspopup="true" aria-controls="league-navigation-menu" onClick={() => setOpenNavigationMenu((menu) => menu === 'league' ? null : 'league')}>League <ChevronDown size={14} aria-hidden="true" /></button>
          {openNavigationMenu === 'league' && <div id="league-navigation-menu" className="nav-dropdown-menu">{leagueMenuItems.map(({ label, view: nextView }) => <button type="button" key={label} className={view === nextView ? 'nav-menu-item-active' : ''} onClick={() => navigateTo(nextView)}>{label}</button>)}</div>}
        </div>
        <div className="nav-dropdown">
          <button type="button" className={`nav-button nav-dropdown-trigger ${playerNavigationViews.includes(view) ? 'nav-button-active' : ''}`} aria-expanded={openNavigationMenu === 'players'} aria-haspopup="true" aria-controls="players-navigation-menu" onClick={() => setOpenNavigationMenu((menu) => menu === 'players' ? null : 'players')}>Players <ChevronDown size={14} aria-hidden="true" /></button>
          {openNavigationMenu === 'players' && <div id="players-navigation-menu" className="nav-dropdown-menu">{playerMenuItems.map(({ label, view: nextView }) => <button type="button" key={label} className={view === nextView ? 'nav-menu-item-active' : ''} onClick={() => label === 'Scoring Leaders' ? navigateToScoringLeaders() : navigateTo(nextView)}>{label}</button>)}</div>}
        </div>
        <button type="button" className={`nav-button ${view === 'matchups' ? 'nav-button-active' : ''}`} onClick={() => navigateTo('matchups')} aria-current={view === 'matchups' ? 'page' : undefined}>Fantasycast</button>
        <button type="button" className={`nav-button ${view === 'standings' ? 'nav-button-active' : ''}`} onClick={() => navigateTo('standings')} aria-current={view === 'standings' ? 'page' : undefined}>Standings</button>
        <div className="nav-dropdown">
          <button type="button" className={`nav-button nav-dropdown-trigger ${view === 'opposing-team' ? 'nav-button-active' : ''}`} aria-expanded={openNavigationMenu === 'opposing-teams'} aria-haspopup="true" aria-controls="opposing-teams-navigation-menu" onClick={() => setOpenNavigationMenu((menu) => menu === 'opposing-teams' ? null : 'opposing-teams')}>Opposing Teams <ChevronDown size={14} aria-hidden="true" /></button>
          {openNavigationMenu === 'opposing-teams' && <div id="opposing-teams-navigation-menu" className="nav-dropdown-menu nav-opposing-team-menu">{opposingTeamOptions.length ? opposingTeamOptions.map((member) => <button type="button" key={member.id} className={view === 'opposing-team' && selectedOpposingTeamId === member.id ? 'nav-menu-item-active' : ''} onClick={() => navigateToOpposingTeam(member.id)}>{member.teamName}</button>) : <span className="nav-menu-empty">No opposing teams yet</span>}</div>}
        </div>
        <button type="button" className={`nav-button ${view === 'lm-tools' ? 'nav-button-active' : ''}`} onClick={() => navigateTo('lm-tools')} aria-current={view === 'lm-tools' ? 'page' : undefined}>LM Tools</button>
      </nav>
      <div className="topbar-actions">
        <ThemePreferenceControl />
        <div className="header-profile"><span className="profile-avatar">{user.name.charAt(0).toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.email}</small></span></div>
        {!demoMode && <button className="sign-out-button" type="button" onClick={signOut}>Sign out</button>}
      </div>
    </header>
    <div className="main-content-inner">
      {demoMode && <div className="notice-banner" role="status"><Shield size={18} /><span><strong>Local preview mode</strong><small>Demo league changes last only for this browser session. Accounts, invitations, and shared leagues need database setup.</small></span></div>}
      {headerContent()}
      {message && <div className="inline-alert" role="alert">{message}</div>}
      {renderCurrentView()}
      <footer className="app-footer"><span>Player data: SportsDataIO NFL API</span><span>Player bios, stats, and schedule use your API subscription</span></footer>
    </div>
    {manageLeaguesOpen && activeLeagueId && !demoMode && <div className="manage-leagues-backdrop" onClick={() => setManageLeaguesOpen(false)}>
      <section
        className="manage-leagues-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="manage-leagues-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="manage-leagues-dialog-heading">
          <h2 id="manage-leagues-title">Manage leagues</h2>
          <button autoFocus type="button" className="icon-control" onClick={() => { setManageLeaguesOpen(false); activeLeagueSelectRef.current?.focus() }} aria-label="Close league management"><X size={18} /></button>
        </div>
        {renderLeagueManager()}
      </section>
    </div>}
    {currentProfile && <div className="profile-backdrop" onClick={() => setProfile(null)}><div className="profile-dialog-wrap" onClick={(event) => event.stopPropagation()}><PlayerProfile player={currentProfile} positionRank={positionRanks.get(currentProfile.id) ?? null} matchup={matchupForPlayer(currentProfile)} matchupError={playerMatchupError} statsError={playerData?.statsError ?? null} season={playerData?.season ?? league?.season ?? 2026} statsThrough={playerData?.statsThrough ?? 'No weekly statistics available'} onClose={() => setProfile(null)} /></div></div>}
    {leagueLoading && <div className="sync-indicator" aria-live="polite"><span className="loading-pulse" /> Syncing league</div>}
  </main>
}
