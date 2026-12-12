'use client'

import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/auth/client'

type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password'

export default function AuthGate({
  configured,
  redirectTo = '/',
  initialError = '',
  initialSuccess = false,
}: {
  configured: boolean
  redirectTo?: string
  initialError?: string
  initialSuccess?: boolean
}) {
  const [mode, setMode] = useState<AuthMode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState(initialError)
  const [status, setStatus] = useState(initialSuccess ? 'Email confirmed successfully! You can now log in.' : '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [canResendConfirmation, setCanResendConfirmation] = useState(false)
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setStatus('')
    setCanResendConfirmation(false)
    setIsSubmitting(true)
    try {
      const supabase = createClient()
      if (mode === 'forgot-password') {
        const callbackUrl = new URL('/auth/callback', window.location.origin)
        callbackUrl.searchParams.set('next', '/reset-password')
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl.toString() })
        if (resetError) throw resetError
        setStatus('If an account exists for this email, a password reset link is on its way.')
        return
      }

      const callbackUrl = new URL('/auth/callback', window.location.origin)
      callbackUrl.searchParams.set('next', '/')
      callbackUrl.searchParams.set('emailConfirmation', '1')
      const { data, error: authError } = mode === 'sign-up'
        ? await supabase.auth.signUp({
          email,
          password,
          options: { data: { name }, emailRedirectTo: callbackUrl.toString() },
        })
        : await supabase.auth.signInWithPassword({ email, password })
      if (authError) throw authError
      if (mode === 'sign-up' && !data.session) {
        setStatus('Check your email to confirm your account, then use the link to finish signing in.')
        setCanResendConfirmation(true)
        return
      }
      window.location.assign(redirectTo)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Authentication failed.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function resendConfirmation() {
    setError('')
    setStatus('')
    setIsResendingConfirmation(true)
    try {
      const callbackUrl = new URL('/auth/callback', window.location.origin)
      callbackUrl.searchParams.set('next', '/')
      callbackUrl.searchParams.set('emailConfirmation', '1')
      const { error: resendError } = await createClient().auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: callbackUrl.toString() },
      })
      if (resendError) throw resendError
      setStatus('Supabase accepted the resend request. Check your inbox and spam folder; if no email arrives, check the project’s SMTP settings and Auth logs.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not resend the confirmation email.')
    } finally {
      setIsResendingConfirmation(false)
    }
  }

  const isForgotPassword = mode === 'forgot-password'

  return <main className="auth-page"><section className="auth-card">
    <img className="auth-mascot" src="/famous-pirate.png" alt="" />
    <div className="eyebrow">FAMOUS · WEEKLY IDP</div>
    <h1>{!configured ? 'League setup required' : isForgotPassword ? 'Reset your password' : mode === 'sign-in' ? 'Welcome back' : 'Create your account'}</h1>
    {!configured ? <>
      <p>Set <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>, and <code>DATABASE_URL</code> to enable secure, persistent leagues.</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
    </> : <>
      <p>{isForgotPassword ? 'Enter your email and we’ll send a password reset link.' : 'Sign in to manage your team and join fantasy leagues.'}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'sign-up' && <label>Display name<input autoComplete="name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>}
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        {!isForgotPassword && <div className="auth-password-field">
          <label htmlFor="auth-password">Password</label>
          <div className="password-input-wrap">
            <input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <button className="password-visibility-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((current) => !current)}>
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
          </div>
        </div>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        {status && <p role="status">{status}</p>}
        <button className="button-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Working…' : isForgotPassword ? 'Send reset link' : mode === 'sign-up' ? 'Create account' : 'Sign in'}</button>
      </form>
      {canResendConfirmation && <button className="auth-mode-toggle" type="button" onClick={resendConfirmation} disabled={isResendingConfirmation}>{isResendingConfirmation ? 'Sending…' : 'Resend verification email'}</button>}
      {isForgotPassword
        ? <button className="auth-mode-toggle" type="button" onClick={() => { setError(''); setStatus(''); setCanResendConfirmation(false); setMode('sign-in') }}>Back to sign in</button>
        : <>
          {mode === 'sign-in' && <button className="auth-mode-toggle" type="button" onClick={() => { setError(''); setStatus(''); setCanResendConfirmation(false); setMode('forgot-password') }}>Forgot password?</button>}
          <button className="auth-mode-toggle" type="button" onClick={() => { setError(''); setStatus(''); setCanResendConfirmation(false); setMode((current) => current === 'sign-in' ? 'sign-up' : 'sign-in') }}>{mode === 'sign-in' ? 'Need an account? Sign up' : 'Already have an account? Sign in'}</button>
        </>}
    </>}
  </section></main>
}
