'use client'

import { useMemo, useState } from 'react'
import useSWR, { mutate } from 'swr'
import { Activity, ArrowLeft, ArrowRight, BarChart3, CalendarDays, Check, ChevronDown, ClipboardList, Clock3, Menu, Search, Shield, Users, X } from 'lucide-react'
import { defensiveStatCatalog, catalogCategories } from '@/lib/defensive-stat-catalog'
import { NFL_TEAMS, getNflTeam } from '@/lib/nfl-teams'
import { ROSTER_LIMIT, STARTER_SLOTS, getNextPickTeam } from '@/lib/league/state'
import type { DefensiveStats, LeagueAction, LeagueState, NflPlayer, RosterEntry } from '@/lib/league/types'

type View = 'team' | 'draft' | 'players' | 'league' | 'teams' | 'lm-tools'
type LeagueSnapshot = LeagueState & { revision: number }
type PlayerResponse = { season: number; statsThrough: string; players: NflPlayer[]; error?: string; detail?: string }

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { cache: 'no-store' })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? result.detail ?? 'Unable to load data')
  return result as T
}

const STAT_LABELS: { key: keyof DefensiveStats; label: string; short: string }[] = [
  { key: 'games', label: 'Games played', short: 'GP' }, { key: 'soloTackles', label: 'Solo tackles', short: 'SOLO' },
  { key: 'assistedTackles', label: 'Assisted tackles', short: 'AST' }, { key: 'tackles', label: 'Total tackles', short: 'TKL' },
  { key: 'sacks', label: 'Sacks', short: 'SACK' }, { key: 'sackYards', label: 'Sack yards', short: 'SCK YDS' },
  { key: 'tacklesForLoss', label: 'Tackles for loss', short: 'TFL' }, { key: 'quarterbackHits', label: 'Quarterback hits', short: 'QB HIT' },
  { key: 'interceptions', label: 'Interceptions', short: 'INT' }, { key: 'interceptionYards', label: 'Interception yards', short: 'INT YDS' },
  { key: 'passesDefended', label: 'Passes defended', short: 'PD' }, { key: 'forcedFumbles', label: 'Forced fumbles', short: 'FF' },
  { key: 'fumblesRecovered', label: 'Fumble recoveries', short: 'FR' }, { key: 'fumbleRecoveryYards', label: 'Fumble recovery yards', short: 'FR YDS' },
  { key: 'safeties', label: 'Safeties', short: 'SFTY' }, { key: 'defensiveTouchdowns', label: 'Defensive touchdowns', short: 'TD' },
  { key: 'missedTackles', label: 'Missed tackles', short: 'MTKL' },
]

function points(stats: DefensiveStats) {
  return stats.soloTackles + stats.assistedTackles * 0.5 + stats.sacks * 3 + stats.interceptions * 4 + stats.forcedFumbles * 2 + stats.fumblesRecovered * 2 + stats.passesDefended + stats.safeties * 4 + stats.defensiveTouchdowns * 6 + stats.tacklesForLoss + stats.quarterbackHits * 0.5
}

function teamScore(roster: RosterEntry[]) { return roster.reduce((sum, entry) => sum + points(entry.player.stats), 0) }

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

function PlayerPhoto({ player, large = false }: { player: NflPlayer; large?: boolean }) {
  return <span className={`player-photo ${large ? 'player-photo-large' : ''}`}>
    {player.headshot ? <img src={player.headshot} alt={`${player.name} player portrait`} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none' }} /> : <span aria-hidden="true">{player.name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span>}
  </span>
}

function PlayerButton({ player, onOpen }: { player: NflPlayer; onOpen: (player: NflPlayer) => void }) {
  return <button className="player-name-button" onClick={() => onOpen(player)}>{player.name}</button>
}

function PlayerProfile({ player, onClose }: { player: NflPlayer; onClose: () => void }) {
  const team = getNflTeam(player.team)
  const stats = player.stats
  const perGame = (value: number) => stats.games ? (value / stats.games).toFixed(1) : '0.0'
  return <section className="profile-page" role="dialog" aria-modal="true" aria-labelledby="profile-title">
    <div className="profile-toolbar"><button className="icon-control" onClick={onClose} aria-label="Close player profile"><ArrowLeft size={19} /></button><span>PLAYER PROFILE</span><button className="icon-control" onClick={onClose} aria-label="Close profile"><X size={19} /></button></div>
    <div className="profile-hero"><div className="profile-player-art"><PlayerPhoto player={player} large /><TeamLogo team={player.team} large /></div><div className="profile-identity"><span className="eyebrow">{team?.name ?? player.team} · {player.position}</span><h1 id="profile-title">{player.name}</h1><p>2026 regular season · defensive statistics</p><div className="profile-tags"><span>{player.group}</span><span>#{player.number ?? '—'}</span><span>{player.injuryStatus}</span></div></div></div>
    <div className="profile-quick-stats"><div><strong>{stats.tackles}</strong><span>TACKLES</span></div><div><strong>{stats.sacks}</strong><span>SACKS</span></div><div><strong>{stats.interceptions}</strong><span>INT</span></div><div><strong>{points(stats).toFixed(1)}</strong><span>IDP PTS</span></div></div>
    <div className="profile-content-grid"><section className="panel profile-stat-panel"><div className="section-heading"><div><span className="eyebrow">SEASON TOTALS</span><h2>Defensive stat line</h2></div><span className="data-pill">{stats.games} GP</span></div><div className="full-stat-grid">{STAT_LABELS.map(({ key, label }) => <div className="full-stat-cell" key={key}><span>{label}</span><strong>{stats[key]}</strong><small>{perGame(stats[key])} / game</small></div>)}</div></section><aside className="panel profile-bio"><span className="eyebrow">PLAYER DETAILS</span><h2>At a glance</h2><dl><div><dt>Team</dt><dd>{team?.name ?? player.team}</dd></div><div><dt>Position</dt><dd>{player.position} · {player.group}</dd></div><div><dt>Number</dt><dd>{player.number ? `#${player.number}` : '—'}</dd></div><div><dt>Height</dt><dd>{displayHeight(player.height)}</dd></div><div><dt>Weight</dt><dd>{player.weight ? `${player.weight} lb` : '—'}</dd></div><div><dt>Age</dt><dd>{player.age ?? '—'}</dd></div><div><dt>College</dt><dd>{player.college ?? '—'}</dd></div><div><dt>Fantasy points</dt><dd>{points(stats).toFixed(1)}</dd></div></dl></aside></div>
    <p className="data-source-note">Stats are sourced from nflverse’s free weekly player dataset. Player bio and roster details are provided by Sleeper’s free NFL player feed. Figures may lag the latest game. Missed tackle totals are not included in the free stat feed and appear as zero.</p>
  </section>
}

function PlayerStatTable({ players, onOpen, onDraft, draftedIds, showDraftButton = false }: { players: NflPlayer[]; onOpen: (player: NflPlayer) => void; onDraft?: (player: NflPlayer) => void; draftedIds: Set<string>; showDraftButton?: boolean }) {
  return <div className="player-list-wrap"><div className="player-list-heading"><span>PLAYER</span><span>TEAM</span><span>POS</span><span>TKL</span><span>SACK</span><span>INT</span><span>PD</span><span>FF</span><span>PTS</span>{showDraftButton && <span>PICK</span>}</div>
    {players.map((player) => <div className="player-list-row" key={player.id}><div className="player-cell"><PlayerPhoto player={player} /><span><PlayerButton player={player} onOpen={onOpen} /><small>{player.position} · {player.injuryStatus}</small></span></div><div className="team-cell"><TeamLogo team={player.team} /><span>{getNflTeam(player.team)?.abbreviation ?? player.team}</span></div><span className="player-pos-chip">{player.group}</span><span>{player.stats.tackles}</span><span>{player.stats.sacks}</span><span>{player.stats.interceptions}</span><span>{player.stats.passesDefended}</span><span>{player.stats.forcedFumbles}</span><strong className="points-value">{points(player.stats).toFixed(1)}</strong>{showDraftButton && <span>{draftedIds.has(player.id) ? <span className="picked-label">PICKED</span> : <button className="pick-button" onClick={() => onDraft?.(player)}>Draft</button>}</span>}</div>)}
  </div>
}

function StatPills({ player }: { player: NflPlayer }) {
  return <div className="stat-pills"><span><b>{player.stats.tackles}</b> TKL</span><span><b>{player.stats.sacks}</b> SACK</span><span><b>{player.stats.interceptions}</b> INT</span><span><b>{player.stats.passesDefended}</b> PD</span><span><b>{points(player.stats).toFixed(1)}</b> PTS</span></div>
}

function RosterEntryCard({ entry, teamId, onOpen, onMove, onRelease }: { entry: RosterEntry; teamId: string; onOpen: (player: NflPlayer) => void; onMove?: (entry: RosterEntry, slot: string | null) => void; onRelease?: (entry: RosterEntry) => void }) {
  return <article className="roster-player-card"><PlayerPhoto player={entry.player} /><div className="roster-entry-main"><PlayerButton player={entry.player} onOpen={onOpen} /><span>{getNflTeam(entry.player.team)?.name ?? entry.player.team} · {entry.player.position}</span><StatPills player={entry.player} /></div>{teamId === 'you' && <div className="roster-entry-actions">{onMove && <label className="sr-only" htmlFor={`slot-${entry.player.id}`}>Roster slot for {entry.player.name}</label>}{onMove && <select id={`slot-${entry.player.id}`} value={entry.slot ?? ''} onChange={(event) => onMove(entry, event.target.value || null)}><option value="">Bench</option>{STARTER_SLOTS.filter((slot) => slot === 'FLEX' || (slot.startsWith('DL') && entry.player.group === 'DL') || (slot.startsWith('LB') && entry.player.group === 'LB') || (slot.startsWith('DB') && entry.player.group === 'DB')).map((slot) => <option key={slot} value={slot}>{slot}</option>)}</select>}{onRelease && <button className="subtle-button" onClick={() => onRelease(entry)}>Drop</button>}</div>}</article>
}

function LoadingState({ label }: { label: string }) { return <div className="loading-card"><span className="loading-pulse" />{label}</div> }

export default function FamousIdpApp() {
  const [view, setView] = useState<View>('team')
  const [menuOpen, setMenuOpen] = useState(false)
  const [catalogCategory, setCatalogCategory] = useState('All')
  const [catalogQuery, setCatalogQuery] = useState('')
  const [profile, setProfile] = useState<NflPlayer | null>(null)
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('All')
  const [playerLimit, setPlayerLimit] = useState(60)
  const [draftLimit, setDraftLimit] = useState(24)
  const [message, setMessage] = useState('')
  const { data: league, error: leagueError, isLoading: leagueLoading } = useSWR<LeagueSnapshot>('/api/mock-league', fetchJson, { refreshInterval: 10000, revalidateOnFocus: true })
  const { data: playerData, error: playerError, isLoading: playersLoading } = useSWR<PlayerResponse>('/api/players', fetchJson, { revalidateOnFocus: false, dedupingInterval: 300000 })
  const roster = league?.teams.find((team) => team.id === 'you')?.roster ?? []
  const opponentRoster = league?.teams.find((team) => team.id === 'opponent')?.roster ?? []
  const players = playerData?.players ?? []
  const draftedIds = useMemo(() => new Set(league?.picks.map((pick) => pick.player.id) ?? []), [league?.picks])
  const availablePlayers = useMemo(() => players.filter((player) => !draftedIds.has(player.id)), [players, draftedIds])
  const filteredPlayers = useMemo(() => players.filter((player) => {
    const matchesText = `${player.name} ${player.team} ${player.position}`.toLowerCase().includes(query.toLowerCase())
    return matchesText && (group === 'All' || player.group === group)
  }).sort((a, b) => points(b.stats) - points(a.stats)), [players, query, group])
  const draftPlayers = useMemo(() => availablePlayers.filter((player) => {
    const matchesText = `${player.name} ${player.team} ${player.position}`.toLowerCase().includes(query.toLowerCase())
    return matchesText && (group === 'All' || player.group === group)
  }).sort((a, b) => points(b.stats) - points(a.stats)), [availablePlayers, query, group])

  async function runAction(action: LeagueAction) {
    setMessage('')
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

  const currentTurn = league ? getNextPickTeam(league) : 'you'
  const teamById = (id: string) => league?.teams.find((team) => team.id === id)
  const nextDraftLabel = league ? new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(league.nextDraftAt)) : 'Wednesday'

  function headerContent() {
    const title: Record<View, string> = { team: 'My Team', draft: 'Draft Room', players: 'Defenders', league: 'Mock League', teams: 'NFL Teams', 'lm-tools': 'LM Tools' }
    const subtitle: Record<View, string> = { team: 'Set and manage this week’s defensive roster.', draft: 'A fresh snake draft every Wednesday.', players: 'Browse the full defensive player pool and season stats.', league: 'Two managers. One weekly IDP league.', teams: 'All 32 NFL teams, with consistent official marks.', 'lm-tools': 'Review the defensive statistics available to your league.' }
    return <header className="main-header"><div><div className="eyebrow">FAMOUS · 2026 IDP SEASON</div><h1>{title[view]}</h1><p>{subtitle[view]}</p></div><div className="week-badge"><CalendarDays size={15} /><span>WEEK {String(league?.week ?? 11).padStart(2, '0')}</span></div></header>
  }

  function renderTeam() {
    if (!league) return <LoadingState label="Loading your roster…" />
    const starterEntries = STARTER_SLOTS.map((slot) => ({ slot, entry: roster.find((item) => item.slot === slot) }))
    const bench = roster.filter((entry) => !entry.slot)
    return <div className="screen-stack"><section className="panel team-summary-panel"><div className="team-summary-top"><div className="team-mark"><Shield size={21} /></div><div><span className="eyebrow">YOUR MOCK FRANCHISE</span><h2>Gridiron Guardians</h2><p>Week {league.week} · {roster.length} / {ROSTER_LIMIT} rostered</p></div><button className="button-primary" onClick={() => setView('draft')}>{league.draftStatus === 'active' ? 'Continue draft' : league.draftStatus === 'complete' ? 'Draft complete' : 'Open draft'}<ArrowRight size={15} /></button></div><div className="team-total-strip"><div><span>Season IDP points</span><strong>{teamScore(roster).toFixed(1)}</strong></div><div><span>Starters filled</span><strong>{roster.filter((entry) => entry.slot).length} / {STARTER_SLOTS.length}</strong></div><div><span>Draft picks</span><strong>{league.picks.filter((pick) => pick.teamId === 'you').length} / {ROSTER_LIMIT}</strong></div></div></section>
      {league.draftStatus === 'scheduled' && <div className="notice-banner"><Clock3 size={18} /><span><strong>Next weekly draft</strong><small>{nextDraftLabel} · New player pool every week</small></span><button onClick={() => setView('draft')}>Draft room <ArrowRight size={14} /></button></div>}
      <section className="panel roster-panel"><div className="section-heading"><div><span className="eyebrow">STARTING LINEUP</span><h2>Defensive depth chart</h2></div><span className="data-pill">9 STARTERS</span></div><div className="roster-grid">{starterEntries.map(({ slot, entry }) => <div className={`roster-slot ${entry ? 'roster-slot-filled' : ''}`} key={slot}><span className="slot-label">{slot}</span>{entry ? <RosterEntryCard entry={entry} teamId="you" onOpen={setProfile} onMove={(item, nextSlot) => safely({ type: 'move-player', playerId: item.player.id, slot: nextSlot })} onRelease={(item) => safely({ type: 'release-player', playerId: item.player.id })} /> : <div className="empty-roster-slot"><span>+</span><small>{slot.startsWith('DL') ? 'Defensive line' : slot.startsWith('LB') ? 'Linebacker' : slot.startsWith('DB') ? 'Defensive back' : 'IDP flex'}</small></div>}</div>)}</div></section>
      <section className="panel roster-panel"><div className="section-heading"><div><span className="eyebrow">BENCH</span><h2>Reserve defenders</h2></div><span className="data-pill">{bench.length} / 5</span></div>{bench.length ? <div className="reserve-list">{bench.map((entry) => <RosterEntryCard key={entry.player.id} entry={entry} teamId="you" onOpen={setProfile} onMove={(item, nextSlot) => safely({ type: 'move-player', playerId: item.player.id, slot: nextSlot })} onRelease={(item) => safely({ type: 'release-player', playerId: item.player.id })} />)}</div> : <p className="empty-copy">Your extra draft picks will land here. Use the slot menu to promote a reserve into the starting lineup.</p>}</section></div>
  }

  function renderDraft() {
    if (!league) return <LoadingState label="Loading weekly draft…" />
    const active = league.draftStatus === 'active'
    const completed = league.draftStatus === 'complete'
    const canPick = active && currentTurn === 'you'
    return <div className="screen-stack"><section className="panel draft-hero"><div className="draft-hero-copy"><span className="eyebrow">WEEK {String(league.week).padStart(2, '0')} · SNAKE DRAFT</span><h2>{completed ? 'This week’s roster is set.' : active ? canPick ? 'You’re on the clock.' : 'Sunday Storm is picking…' : 'A new defensive unit, every week.'}</h2><p>{completed ? 'Advance to the next NFL week to reset both rosters and open a fresh player pool.' : `Two mock managers · 14 rounds · next scheduled ${nextDraftLabel}`}</p>{!active && !completed && <button className="button-primary" onClick={() => safely({ type: 'start-draft' })}>Start week {league.week} draft <ArrowRight size={15} /></button>}{completed && league.week < 18 && <button className="button-primary" onClick={() => safely({ type: 'next-week' })}>Start next week <ArrowRight size={15} /></button>}</div><div className="draft-progress-ring"><strong>{league.picks.length}<small> / 28</small></strong><span>PICKS MADE</span></div></section>
      <div className="draft-team-strip">{league.teams.map((team) => <article className={`panel draft-team-card ${currentTurn === team.id && active ? 'turn-active' : ''}`} key={team.id}><span className="team-label">{team.manager}</span><strong>{team.name}</strong><span>{team.roster.length} / {ROSTER_LIMIT} defenders · {teamScore(team.roster).toFixed(1)} season IDP pts</span></article>)}</div>
      {message && <div className="inline-alert" role="alert">{message}</div>}
      {active && <section className="panel draft-picks-panel"><div className="section-heading"><div><span className="eyebrow">DRAFT BOARD</span><h2>{canPick ? 'Available defenders' : 'Opponent pick in progress'}</h2></div><span className="data-pill">ROUND {Math.min(14, Math.ceil((league.picks.length + 1) / 2))} · PICK {league.picks.length + 1}</span></div>{canPick ? <><div className="player-filters draft-search-filter"><label className="search-field"><Search size={17} /><span className="sr-only">Search draft players</span><input value={query} onChange={(event) => { setQuery(event.target.value); setDraftLimit(24) }} placeholder="Search the draft pool" /></label><label className="filter-select"><span className="sr-only">Filter draft positions</span><select value={group} onChange={(event) => { setGroup(event.target.value); setDraftLimit(24) }}><option>All</option><option>DL</option><option>LB</option><option>DB</option></select><ChevronDown size={14} /></label></div>{draftPlayers.length ? <PlayerStatTable players={draftPlayers.slice(0, draftLimit)} onOpen={setProfile} onDraft={handlePick} draftedIds={draftedIds} showDraftButton /> : <p className="empty-copy">No available defenders match this search.</p>}{draftPlayers.length > draftLimit && <button className="load-more-button" onClick={() => setDraftLimit((limit) => limit + 24)}>Load {Math.min(24, draftPlayers.length - draftLimit)} more defenders</button>}</> : <div className="opponent-turn"><span className="loading-pulse" /> The auto manager will make its pick after your selection.</div>}</section>}
      <section className="panel pick-history-panel"><div className="section-heading"><div><span className="eyebrow">PICK HISTORY</span><h2>Draft so far</h2></div><span className="data-pill">{league.picks.length} PICKS</span></div>{league.picks.length ? <div className="pick-history-list">{league.picks.slice().reverse().map((pick) => <button key={pick.number} className="pick-history-row" onClick={() => setProfile(pick.player)}><span className="pick-number">{pick.round}.{String(pick.number).padStart(2, '0')}</span><PlayerPhoto player={pick.player} /><span className="pick-name"><strong>{pick.player.name}</strong><small>{pick.player.position} · {pick.player.team}</small></span><span className="pick-team-name">{teamById(pick.teamId)?.name}</span><ArrowRight size={14} /></button>)}</div> : <p className="empty-copy">Start the draft to see each selection here. The first pick belongs to Gridiron Guardians.</p>}</section>
      {message && <div className="inline-alert" role="alert">{message}</div>}
    </div>
  }

  function renderPlayers() {
    return <div className="screen-stack"><div className="player-filters"><label className="search-field"><Search size={17} /><span className="sr-only">Search defenders</span><input value={query} onChange={(event) => { setQuery(event.target.value); setPlayerLimit(60); setDraftLimit(24) }} placeholder="Search name, team, position" /></label><label className="filter-select"><span className="sr-only">Position group</span><select value={group} onChange={(event) => { setGroup(event.target.value); setPlayerLimit(60); setDraftLimit(24) }}><option>All</option><option>DL</option><option>LB</option><option>DB</option></select><ChevronDown size={14} /></label></div><div className="data-source-banner"><Activity size={15} /><span>{playerData ? `${playerData.season} season · ${playerData.statsThrough}` : 'Free NFL roster and stat feeds'}</span></div>{playerError ? <div className="inline-alert" role="alert">{playerError.message}. Try reloading the player list.</div> : playersLoading ? <LoadingState label="Loading NFL player roster and stats…" /> : <section className="panel player-table-panel"><div className="section-heading"><div><span className="eyebrow">DEFENSIVE PLAYER POOL</span><h2>{filteredPlayers.length.toLocaleString()} defenders</h2></div><span className="data-pill">SORTED BY IDP PTS</span></div><PlayerStatTable players={filteredPlayers.slice(0, playerLimit)} onOpen={setProfile} draftedIds={draftedIds} /></section>}{filteredPlayers.length > playerLimit && <button className="load-more-button" onClick={() => setPlayerLimit((limit) => limit + 60)}>Load {Math.min(60, filteredPlayers.length - playerLimit)} more defenders</button>}</div>
  }

  function renderLeague() {
    if (!league) return <LoadingState label="Loading league standings…" />
    return <div className="screen-stack"><section className="panel league-overview"><div className="league-overview-top"><div><span className="eyebrow">SHARED MOCK LEAGUE</span><h2>Famous Weekly IDP</h2><p>Two-team head-to-head · 2026 season · Wednesday snake draft</p></div><span className="league-state-chip"><span /> {league.draftStatus}</span></div><div className="league-pairing">{league.teams.map((team, index) => <article className="league-team-card" key={team.id}><div className="league-team-icon">{index === 0 ? 'GG' : 'SS'}</div><span className="eyebrow">{team.manager}</span><h3>{team.name}</h3><strong>{teamScore(team.roster).toFixed(1)} <small>IDP PTS</small></strong><span>{team.roster.length} players rostered</span></article>)}</div><div className="league-rule-strip"><span><Users size={15} /> 2 managers</span><span><ClipboardList size={15} /> 14 picks each</span><span><CalendarDays size={15} /> Every Wednesday</span></div></section>
    <section className="panel league-rosters-panel"><div className="section-heading"><div><span className="eyebrow">ROSTER COMPARISON</span><h2>League rosters</h2></div><button className="text-action" onClick={() => setView('team')}>Manage mine <ArrowRight size={14} /></button></div>{league.teams.map((team) => <div className="opponent-roster-block" key={team.id}><div className="opponent-heading"><strong>{team.name}</strong><span>{team.roster.length} players · {teamScore(team.roster).toFixed(1)} pts</span></div>{team.roster.length ? team.roster.map((entry) => <RosterEntryCard key={entry.player.id} entry={entry} teamId={team.id} onOpen={setProfile} />) : <p className="empty-copy">No defenders drafted yet.</p>}</div>)}</section><section className="panel scoring-panel"><div className="section-heading"><div><span className="eyebrow">SCORING SETTINGS</span><h2>IDP standard</h2></div><BarChart3 size={18} /></div><div className="scoring-grid">{[['Solo tackle', '1.0'], ['Assisted tackle', '0.5'], ['Sack', '3.0'], ['Interception', '4.0'], ['Forced fumble', '2.0'], ['Fumble recovery', '2.0'], ['Pass defended', '1.0'], ['Safety', '4.0'], ['Defensive TD', '6.0'], ['Tackle for loss', '1.0'], ['QB hit', '0.5']].map(([name, value]) => <div key={name}><span>{name}</span><strong>{value}</strong></div>)}</div></section><button className="reset-demo-button" onClick={() => safely({ type: 'reset' })}>Reset shared demo league</button></div>
  }

  function renderCatalog() {
    const matchingStats = defensiveStatCatalog.filter((stat) => {
      const matchesCategory = catalogCategory === 'All' || stat.category === catalogCategory
      const matchesSearch = `${stat.name} ${stat.subcategory} ${stat.description}`.toLowerCase().includes(catalogQuery.toLowerCase())
      return matchesCategory && matchesSearch
    })

    return <div className="screen-stack"><section className="panel lm-tools-intro"><div><span className="eyebrow">LEAGUE MANAGER</span><h2>Defensive stat catalog</h2><p>Browse the stats available for your IDP league. Availability depends on the source and season.</p></div><span className="data-pill">{matchingStats.length} STATS</span></section><div className="lm-tools-filters"><label className="search-field"><Search size={17} /><span className="sr-only">Search defensive statistics</span><input value={catalogQuery} onChange={(event) => setCatalogQuery(event.target.value)} placeholder="Search stats or categories" /></label><label className="filter-select"><span className="sr-only">Filter stat category</span><select value={catalogCategory} onChange={(event) => setCatalogCategory(event.target.value)}><option>All</option>{catalogCategories.map((category) => <option key={category}>{category}</option>)}</select><ChevronDown size={14} /></label></div><section className="panel lm-catalog-panel"><div className="lm-catalog-header"><span>STATISTIC</span><span>CATEGORY</span><span>TYPE</span><span>AVAILABILITY</span></div>{matchingStats.map((stat) => <article className="lm-catalog-row" key={stat.id}><div className="lm-catalog-stat"><strong>{stat.name}</strong><small>{stat.subcategory} · {stat.dataSource}</small><p>{stat.description}</p></div><span className="lm-category-cell">{stat.category}</span><span className="lm-type-cell">{stat.statType}</span><span className={`availability-pill availability-${stat.availability}`}>{stat.availability.replaceAll('-', ' ')}</span></article>)}{matchingStats.length === 0 && <p className="empty-copy">No stats match this search.</p>}</section></div>
  }

  function renderTeams() {
    return <div className="screen-stack"><section className="panel teams-intro"><span className="eyebrow">NFL DIRECTORY</span><h2>Every team. One visual system.</h2><p>Team marks are served from ESPN’s public team-logo CDN, with the same size and treatment throughout the app.</p></section><div className="nfl-team-grid">{NFL_TEAMS.map((team) => <article className="panel nfl-team-card" key={team.abbreviation}><span className="nfl-team-logo"><img src={team.logo} alt={`${team.name} logo`} loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none' }} /></span><strong>{team.name}</strong><span>{team.abbreviation}</span></article>)}</div></div>
  }

  const navItems: { id: View; label: string; icon: typeof Shield }[] = [
    { id: 'team', label: 'My Team', icon: Shield }, { id: 'draft', label: 'Draft', icon: ClipboardList },
    { id: 'players', label: 'Players', icon: Search }, { id: 'league', label: 'League', icon: Users }, { id: 'teams', label: 'NFL Teams', icon: Activity }, { id: 'lm-tools', label: 'LM Tools', icon: BarChart3 },
  ]

  if (leagueError) return <main className="app-error"><h1>Mock league unavailable</h1><p>{leagueError.message}. Reload the page to try again.</p></main>

  return <main className="famous-app"><aside className={`desktop-sidebar ${menuOpen ? 'mobile-sidebar-open' : ''}`}><div className="brand-lockup"><img src="/famous-pirate.png" alt="Famous pirate mascot" /><span>FAMOUS<small>WEEKLY IDP</small></span><button className="drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={20} /></button></div><div className="sidebar-league"><span className="sidebar-league-mark">F</span><span><small>ACTIVE LEAGUE</small><strong>Famous Weekly</strong></span><ChevronDown size={14} /></div><nav aria-label="Primary navigation">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={`nav-button ${view === id ? 'nav-button-active' : ''}`} onClick={() => { setView(id); setMenuOpen(false) }} aria-current={view === id ? 'page' : undefined}><Icon size={18} />{label}{id === 'draft' && league?.draftStatus === 'active' && <span className="nav-live-dot" />}</button>)}</nav><div className="sidebar-bottom"><span className="online-indicator" /><span>Shared mock league</span><small>Two managers · weekly reset</small></div></aside>
    {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} />}
    <div className="app-content"><div className="mobile-topline"><button className="menu-toggle" onClick={() => setMenuOpen(true)} aria-label="Open page navigation" aria-expanded={menuOpen}><Menu size={23} /></button><span className="mobile-brand-lockup"><img src="/famous-pirate.png" alt="" />FAMOUS</span><span className="mobile-week-mark">WEEK {String(league?.week ?? 11).padStart(2, '0')}</span></div><div className="main-content-inner">{headerContent()}{message && view !== 'draft' && <div className="inline-alert" role="alert">{message}</div>}{view === 'team' ? renderTeam() : view === 'draft' ? renderDraft() : view === 'players' ? renderPlayers() : view === 'league' ? renderLeague() : view === 'teams' ? renderTeams() : renderCatalog()}<footer className="app-footer"><span>Player feed: Sleeper API</span><span>Stats: nflverse · free, non-live data</span></footer></div></div>
    {profile && <div className="profile-backdrop" onClick={() => setProfile(null)}><div className="profile-dialog-wrap" onClick={(event) => event.stopPropagation()}><PlayerProfile player={profile} onClose={() => setProfile(null)} /></div></div>}
    {leagueLoading && <div className="sync-indicator" aria-live="polite"><span className="loading-pulse" /> Syncing league</div>}
  </main>
}
