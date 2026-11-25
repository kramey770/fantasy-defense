import { NextResponse } from 'next/server'
import { getNeonAuth } from '@/lib/auth/server'

const authHandlers = getNeonAuth()?.handler()
const unavailable = () => NextResponse.json({ error: 'Authentication is not configured.' }, { status: 503 })

export const GET = authHandlers?.GET ?? unavailable
export const POST = authHandlers?.POST ?? unavailable
export const PUT = authHandlers?.PUT ?? unavailable
export const DELETE = authHandlers?.DELETE ?? unavailable
export const PATCH = authHandlers?.PATCH ?? unavailable
