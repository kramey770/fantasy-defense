import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabaseAuthConfig } from '@/lib/auth/config'

const otpTypes = ['email', 'email_change', 'invite', 'magiclink', 'recovery', 'signup'] as const
type CallbackOtpType = typeof otpTypes[number]

function safeNextPath(value: string | null) {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/'
}

function isCallbackOtpType(value: string | null): value is CallbackOtpType {
  return value !== null && otpTypes.some((type) => type === value)
}

export async function GET(request: NextRequest) {
  const config = getSupabaseAuthConfig()
  const nextPath = safeNextPath(request.nextUrl.searchParams.get('next'))
  const destination = new URL(nextPath, request.url)
  const isEmailConfirmation = request.nextUrl.searchParams.get('emailConfirmation') === '1' && destination.pathname === '/'
  const code = request.nextUrl.searchParams.get('code')
  const tokenHash = request.nextUrl.searchParams.get('token_hash')
  const otpType = request.nextUrl.searchParams.get('type')
  if (!config) {
    destination.searchParams.set('authError', 'callback')
    return NextResponse.redirect(destination)
  }

  let response = NextResponse.redirect(destination)
  const supabase = createServerClient(config.supabaseUrl, config.publishableKey, {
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

  let error
  if (code) {
    const result = await supabase.auth.exchangeCodeForSession(code)
    error = result.error
  } else if (tokenHash && isCallbackOtpType(otpType)) {
    const result = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: otpType })
    error = result.error
  } else {
    destination.searchParams.set('authError', 'callback')
    return NextResponse.redirect(destination)
  }
  if (error) {
    console.error('Could not complete the Supabase authentication callback:', error)
    destination.searchParams.set('authError', 'callback')
    response.headers.set('Location', destination.toString())
    return response
  }
  if (isEmailConfirmation) {
    destination.searchParams.set('emailConfirmed', '1')
    response.headers.set('Location', destination.toString())
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
    if (signOutError) {
      console.error('Could not clear the temporary Supabase confirmation session:', signOutError)
      destination.searchParams.delete('emailConfirmed')
      destination.searchParams.set('authError', 'callback')
      response.headers.set('Location', destination.toString())
    }
  }
  return response
}
