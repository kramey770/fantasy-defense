'use client'

import { useState, type FormEvent } from 'react'
import { authClient } from '@/lib/auth/client'

export default function AuthGate({ configured, redirectTo = '/' }: { configured: boolean; redirectTo?: string }) {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const result = mode === 'sign-up'
        ? await authClient.signUp.email({ email, password, name })
        : await authClient.signIn.email({ email, password })
      if (result.error) {
        setError(result.error.message ?? 'Authentication failed.')
        return
      }
      window.location.assign(redirectTo)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Authentication failed.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <img className="auth-mascot" src="/famous-pirate.png" alt="" />
    <div className="eyebrow">FAMOUS · WEEKLY IDP</div>
    <h1>{configured ? mode === 'sign-in' ? 'Welcome back' : 'Create your account' : 'League setup required'}</h1>
    {!configured ? <p>Set <code>NEON_AUTH_BASE_URL</code>, <code>NEON_AUTH_COOKIE_SECRET</code> (32+ characters), and <code>DATABASE_URL</code> to enable secure, persistent leagues.</p> : <>
      <p>Sign in to manage your team and join fantasy leagues.</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'sign-up' && <label>Display name<input autoComplete="name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>}
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Working…' : mode === 'sign-up' ? 'Create account' : 'Sign in'}</button>
      </form>
      <button className="auth-mode-toggle" type="button" onClick={() => { setError(''); setMode((current) => current === 'sign-in' ? 'sign-up' : 'sign-in') }}>{mode === 'sign-in' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}</button>
    </>}
  </section></main>
}
