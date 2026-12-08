import AuthGate from '@/components/auth-gate'
import FamousIdpApp from '@/components/famous-idp-app'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { isSupabaseAuthConfigured } from '@/lib/auth/server'
import { isLeagueDbConfigured } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function Page({ searchParams }: { searchParams: Promise<{ authError?: string; emailConfirmed?: string }> }) {
  const { authError, emailConfirmed } = await searchParams
  const initialSuccess = emailConfirmed === '1' && !authError
  const configured = isSupabaseAuthConfigured() && isLeagueDbConfigured
  if (!configured) {
    if (process.env.NODE_ENV !== 'production') {
      return <FamousIdpApp demoMode user={{ id: 'local-preview', name: 'Local Preview', email: 'preview@localhost' }} />
    }
    return <AuthGate configured={false} initialError={authError ? 'The authentication link could not be verified. Please try again.' : ''} initialSuccess={initialSuccess} />
  }

  const { user } = await getCurrentAuthUser()
  if (!user) return <AuthGate configured initialError={authError ? 'The authentication link could not be verified. Please try again.' : ''} initialSuccess={initialSuccess} />
  return <FamousIdpApp user={user} />
}
