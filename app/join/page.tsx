import AuthGate from '@/components/auth-gate'
import JoinLeague from '@/components/join-league'
import { getCurrentAuthUser } from '@/lib/auth/session'
import { isLeagueDbConfigured } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = '' } = await searchParams
  const redirectTo = `/join?token=${encodeURIComponent(token)}`
  const { configured, user } = await getCurrentAuthUser()
  if (!configured || !isLeagueDbConfigured) return <AuthGate configured={false} redirectTo={redirectTo} />
  if (!user) return <AuthGate configured redirectTo={redirectTo} />
  if (!/^[\da-f-]{36}$/i.test(token)) return <main className="app-error"><h1>Invalid invitation</h1><p>This invite link is malformed.</p></main>
  return <JoinLeague token={token} />
}
