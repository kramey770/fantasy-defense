import { createClient, isSupabaseAuthConfigured } from '@/lib/auth/server'

export type AuthenticatedUser = { id: string; name: string; email: string }

export async function getCurrentAuthUser() {
  if (!isSupabaseAuthConfigured()) return { configured: false as const, user: null }
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError') {
    throw new Error('Could not validate the current account session.', { cause: error })
  }
  const email = user?.email ?? ''
  const metadataName = user?.user_metadata.name ?? user?.user_metadata.full_name
  return {
    configured: true as const,
    user: user ? {
      id: user.id,
      name: typeof metadataName === 'string' && metadataName.trim() ? metadataName.trim() : email.split('@')[0] || 'Manager',
      email,
    } satisfies AuthenticatedUser : null,
  }
}
