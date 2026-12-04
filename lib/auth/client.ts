'use client'

import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseAuthConfig } from './config'

let browserClient: SupabaseClient | undefined

export function createClient() {
  const config = getSupabaseAuthConfig()
  if (!config) throw new Error('Supabase authentication is not configured.')

  browserClient ??= createBrowserClient(config.supabaseUrl, config.publishableKey)
  return browserClient
}
