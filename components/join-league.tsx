'use client'

import { useState, type FormEvent } from 'react'

export default function JoinLeague({ token }: { token: string }) {
  const [teamName, setTeamName] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const response = await fetch('/api/leagues/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, teamName }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not join this league.')
      window.location.assign('/')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not join this league.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <img className="auth-mascot" src="/famous-pirate.png" alt="" />
    <div className="eyebrow">LEAGUE INVITATION</div><h1>Join a league</h1>
    <p>Create your team name to accept this shareable invitation.</p>
    <form className="auth-form" onSubmit={submit}>
      <label>Team name<input required maxLength={60} value={teamName} onChange={(event) => setTeamName(event.target.value)} /></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="button-primary" disabled={isSubmitting}>{isSubmitting ? 'Joining…' : 'Join league'}</button>
    </form>
  </section></main>
}
