'use client'

import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Copy,
  Crown,
  Inbox,
  Menu,
  Plus,
  Shield,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react'

const navItems = [
  { label: 'Dashboard', icon: Trophy },
  { label: 'My Roster', icon: Shield },
  { label: 'League', icon: Users },
  { label: 'Weekly Draft', icon: ClipboardList },
]

function EmptyRoster({ onDraft }: { onDraft: () => void }) {
  return (
    <section className="panel roster-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Your lineup</p>
          <h2>My defensive roster</h2>
        </div>
        <span className="locked-pill">Locked until draft</span>
      </div>
      <div className="empty-state">
        <div className="empty-icon"><Shield size={25} strokeWidth={1.5} /></div>
        <h3>No defenders drafted yet</h3>
        <p>Your roster will appear here after this week&apos;s draft.</p>
        <button className="text-button" type="button" onClick={onDraft}>View draft room <ArrowRight size={15} /></button>
      </div>
    </section>
  )
}

function EmptyView({ view, onDraft }: { view: string; onDraft: () => void }) {
  const content = {
    'My Roster': ['My defensive roster', 'Your lineup will appear here after the weekly draft.'],
    League: ['League dashboard', 'Create or join a league to see members, settings, and standings.'],
    'Weekly Draft': ['Weekly draft room', 'Your draft room will unlock when you join a league.'],
  }[view] ?? ['Dashboard', 'Choose a section from the navigation.']

  return (
    <section className="view-placeholder panel">
      <p className="eyebrow">{view}</p>
      <h1>{content[0]}</h1>
      <div className="empty-state">
        <div className="empty-icon"><Shield size={25} strokeWidth={1.5} /></div>
        <h3>{content[0] === 'Weekly draft room' ? 'No draft room open' : 'Nothing here yet'}</h3>
        <p>{content[1]}</p>
        {view === 'Weekly Draft' ? <button className="text-button" type="button" onClick={onDraft}>Return to dashboard <ArrowRight size={15} /></button> : <button className="hero-button" type="button" onClick={onDraft}>View dashboard <ArrowRight size={15} /></button>}
      </div>
    </section>
  )
}

export default function Page() {
  const [activeNav, setActiveNav] = useState('Dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const showDashboard = activeNav === 'Dashboard'

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-row">
          <div className="brand-mark"><Crown size={18} fill="currentColor" /></div>
          <span className="brand-name">TACKLE<span>BOX</span></span>
          <button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={21} /></button>
        </div>
        <div className="league-switcher">
          <div className="league-avatar">+</div>
          <div><span>Current league</span><strong>Create a league</strong></div>
          <ChevronDown size={15} />
        </div>
        <nav aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${activeNav === label ? 'active' : ''}`} onClick={() => { setActiveNav(label); setMenuOpen(false) }} type="button">
              <Icon size={18} strokeWidth={activeNav === label ? 2.5 : 1.8} />{label}
              {label === 'Weekly Draft' && <span className="nav-badge">Soon</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="season-card"><Sparkles size={16} /><div><strong>Built for the bold</strong><span>Defensive fantasy, reimagined.</span></div></div>
          <button className="profile-row" type="button"><div className="profile-avatar">Y</div><span><strong>Your profile</strong><small>Set up your account</small></span><ChevronDown size={15} /></button>
        </div>
      </aside>

      {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <div className="content-wrap">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={22} /></button>
          <div className="mobile-brand"><div className="brand-mark"><Crown size={15} fill="currentColor" /></div><span>TACKLE<span>BOX</span></span></div>
          <div className="topbar-right"><button className="help-button" type="button">How it works</button><div className="top-avatar">Y</div></div>
        </header>
        <div className="page-content">
          {!showDashboard && <EmptyView view={activeNav} onDraft={() => setActiveNav('Dashboard')} />}
          {showDashboard && <div className="dashboard-view">
          <div className="welcome-row"><div><p className="eyebrow">Sunday, September 7</p><h1>Welcome to your<br /><em>defensive season.</em></h1></div><button className="create-button" type="button"><Plus size={18} /> Create league</button></div>
          <section className="hero-card"><div className="hero-copy"><span className="live-tag"><span /> WEEK 01 IS OPEN</span><h2>Make every<br /><strong>tackle count.</strong></h2><p>Play fantasy football the hard way. Build your edge one defender at a time.</p><button className="hero-button" type="button">Create your first league <ArrowRight size={17} /></button></div><div className="hero-art" aria-hidden="true"><div className="art-ring ring-one" /><div className="art-ring ring-two" /><div className="art-number">01</div><div className="art-label">DEFEND<br />YOUR<br />TURF</div></div></section>
          <div className="section-title-row"><div><p className="eyebrow">Game center</p><h2>Your week at a glance</h2></div><button className="icon-button" type="button" aria-label="Calendar"><CalendarDays size={19} /></button></div>
          <div className="dashboard-grid"><div className="panel week-panel"><div className="panel-top"><div><span className="panel-label">NEXT UP</span><h3>Weekly draft</h3></div><div className="date-block"><strong>SEP</strong><span>07</span></div></div><div className="empty-inline"><div className="inline-icon"><ClipboardList size={20} /></div><div><strong>Your draft room is waiting.</strong><p>Join or create a league to get started.</p></div></div><button className="outline-button" type="button">Find a league <ArrowRight size={15} /></button></div><div className="panel league-panel"><div className="panel-top"><div><span className="panel-label">YOUR LEAGUES</span><h3>League dashboard</h3></div><Users size={20} className="muted-icon" /></div><div className="league-empty"><div className="league-outline"><Users size={21} /></div><strong>No leagues yet</strong><p>Create one and invite your crew.</p><button className="gold-link" type="button"><Plus size={15} /> Create league</button></div></div></div>
          <EmptyRoster onDraft={() => setActiveNav('Weekly Draft')} />
          <section className="steps-section"><div><p className="eyebrow">The playbook</p><h2>How it works</h2></div><div className="steps"><div><span>01</span><strong>Create a league</strong><p>Set your rules, invite your people.</p></div><div><span>02</span><strong>Draft weekly</strong><p>Compete for the best defensive matchups.</p></div><div><span>03</span><strong>Own the week</strong><p>Score points. Climb the leaderboard.</p></div></div></section>
          </div>}
        </div>
        <footer><span>TACKLEBOX © 2024</span><span>Defensive fantasy football, built different.</span><button type="button"><Copy size={13} /> Invite a friend</button></footer>
      </div>
    </main>
  )
}
