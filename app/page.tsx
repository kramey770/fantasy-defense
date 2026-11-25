import AuthGate from '@/components/auth-gate'
import FamousIdpApp from '@/components/famous-idp-app'
import { getNeonAuth, isNeonAuthConfigured } from '@/lib/auth/server'
import { isLeagueDbConfigured } from '@/lib/db'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const configured = isNeonAuthConfigured() && isLeagueDbConfigured
  const auth = configured ? getNeonAuth() : null
  if (!auth) {
    if (process.env.NODE_ENV !== 'production') {
      return <FamousIdpApp demoMode user={{ id: 'local-preview', name: 'Local Preview', email: 'preview@localhost' }} />
    }
    return <AuthGate configured={false} />
  }

  const sessionResult = await auth.getSession()
  if (!('data' in sessionResult)) throw new Error('Could not validate the current account session.')
  const user = sessionResult.data?.user
  if (!user) return <AuthGate configured />
  return <FamousIdpApp user={{ id: user.id, name: user.name, email: user.email }} />
}
