import { createNeonAuth } from '@neon/auth/next/server'

const authBaseUrl = process.env.NEON_AUTH_BASE_URL
const authCookieSecret = process.env.NEON_AUTH_COOKIE_SECRET

export function isNeonAuthConfigured() {
  return Boolean(authBaseUrl && authCookieSecret && authCookieSecret.length >= 32)
}

export function getNeonAuth() {
  if (!isNeonAuthConfigured() || !authBaseUrl || !authCookieSecret) return null
  return createNeonAuth({
    baseUrl: authBaseUrl,
    cookies: { secret: authCookieSecret, sessionDataTtl: 300 },
  })
}
