import { NextResponse, type NextRequest } from 'next/server'

export function GET(request: NextRequest) {
  const destination = new URL('/auth/callback', request.url)
  destination.searchParams.set('next', '/reset-password')

  for (const parameter of ['code', 'token_hash', 'type'] as const) {
    const value = request.nextUrl.searchParams.get(parameter)
    if (value) destination.searchParams.set(parameter, value)
  }

  return NextResponse.redirect(destination)
}
