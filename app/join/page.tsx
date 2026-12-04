import AuthGate from '@/components/auth-gate'
import JoinLeague from '@/components/join-league'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { isLeagueDbConfigured } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ token?: string; authError?: string }> }) {
  const { token = '', authError } = await searchParams
  const redirectTo = `/join?token=${encodeURIComponent(token)}`
  const { configured, user } = await getCurrentAuthUser()
  if (!configured || !isLeagueDbConfigured) return <AuthGate configured={false} redirectTo={redirectTo} initialError={authError ? 'The authentication link could not be verified. Please try again.' : ''} />
  if (!user) return <AuthGate configured redirectTo={redirectTo} initialError={authError ? 'The authentication link could not be verified. Please try again.' : ''} />
  if (!/^[\da-f-]{36}$/i.test(token)) return <main className="app-error"><h1>Invalid invitation</h1><p>This invite link is malformed.</p></main>
  return <JoinLeague token={token} />
}
