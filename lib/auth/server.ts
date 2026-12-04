import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabaseAuthConfig } from './config'

export function isSupabaseAuthConfigured() {
  return getSupabaseAuthConfig() !== null
}

export async function createClient() {
  const config = getSupabaseAuthConfig()
  if (!config) throw new Error('Supabase authentication is not configured.')

  const cookieStore = await cookies()
  return createServerClient(config.supabaseUrl, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
        } catch {
          // Server Components cannot write cookies or response headers; proxy.ts handles session refreshes.
        }
      },
    },
  })
}
