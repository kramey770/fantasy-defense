'use client'

import { useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/auth/client'

export default function PasswordResetForm({ initialError = '' }: { initialError?: string }) {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(initialError)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)
    try {
      const { error: updateError } = await createClient().auth.updateUser({ password })
      if (updateError) throw updateError
      window.location.assign('/')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not reset your password.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return <main className="auth-page"><section className="auth-card">
    <img className="auth-mascot" src="/famous-pirate.png" alt="" />
    <div className="eyebrow">FAMOUS · WEEKLY IDP</div>
    <h1>Choose a new password</h1>
    <p>Enter a new password for your account.</p>
    <form className="auth-form" onSubmit={submit}>
      <div className="auth-password-field">
        <label htmlFor="reset-password">New password</label>
        <div className="password-input-wrap">
          <input id="reset-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        <button className="password-visibility-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((current) => !current)}>
          {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
        </div>
      </div>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="button-primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save new password'}</button>
    </form>
  </section></main>
}
