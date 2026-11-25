import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function retired() {
  return NextResponse.json({ error: 'The shared demo league is retired. Use the authenticated /api/leagues endpoints.' }, { status: 410 })
}

export async function GET() {
  return retired()
}

export async function POST() {
  return retired()
}
