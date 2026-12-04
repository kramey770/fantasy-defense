export function getSupabaseAuthConfig() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !publishableKey) return null

  try {
    const url = new URL(supabaseUrl)
    if (url.pathname.replace(/\/$/, '') === '/rest/v1') url.pathname = '/'
    return { supabaseUrl: url.toString().replace(/\/$/, ''), publishableKey }
  } catch {
    return null
  }
}
