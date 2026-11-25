import { getNeonAuth } from '@/lib/auth/server'

export type AuthenticatedUser = { id: string; name: string; email: string }

export async function getCurrentAuthUser() {
  const auth = getNeonAuth()
  if (!auth) return { configured: false as const, user: null }
  const sessionResult = await auth.getSession()
  if (!('data' in sessionResult)) throw new Error('Could not validate the current account session.')
  const user = sessionResult.data?.user
  return {
    configured: true as const,
    user: user ? { id: user.id, name: user.name, email: user.email } satisfies AuthenticatedUser : null,
  }
}
