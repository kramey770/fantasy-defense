import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

function safeNextPath(value: string | null) {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/'
}

export async function GET(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const nextPath = safeNextPath(request.nextUrl.searchParams.get('next'))
  const destination = new URL(nextPath, request.url)
  const code = request.nextUrl.searchParams.get('code')
  if (!supabaseUrl || !publishableKey || !code) {
    destination.searchParams.set('authError', 'callback')
    return NextResponse.redirect(destination)
  }

  let response = NextResponse.redirect(destination)
  const supabase = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.redirect(destination)
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value))
      },
    },
  })

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('Could not complete the Supabase authentication callback:', error)
    destination.searchParams.set('authError', 'callback')
    response.headers.set('Location', destination.toString())
    return response
  }
  return response
}
