import AuthGate from '@/components/auth-gate'
import PasswordResetForm from '@/components/password-reset-form'
import { isSupabaseAuthConfigured } from '@/lib/auth/server'

export const dynamic = 'force-dynamic'

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ authError?: string }> }) {
  const { authError } = await searchParams
  if (!isSupabaseAuthConfigured()) return <AuthGate configured={false} />
  return <PasswordResetForm initialError={authError ? 'The password reset link could not be verified. Request a new link and try again.' : ''} />
}
