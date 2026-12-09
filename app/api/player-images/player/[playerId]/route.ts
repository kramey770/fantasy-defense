import { NextResponse } from 'next/server'
import {
  describeSleeperPhotoMappingError,
  loadSleeperPlayerPhotoMappings,
} from '@/lib/db/sleeper-player-photo-mappings'

type RouteContext = { params: Promise<{ playerId: string }> }

const MAPPING_CACHE_CONTROL = 'no-store'

export async function GET(request: Request, { params }: RouteContext) {
  const { playerId } = await params
  if (!/^[A-Za-z0-9_-]+$/.test(playerId)) {
    return NextResponse.json({ error: 'Invalid SportsDataIO player ID.' }, { status: 400 })
  }

  try {
    const mapping = (await loadSleeperPlayerPhotoMappings([playerId])).get(playerId)
    if (!mapping) return new NextResponse(null, { status: 404, headers: { 'Cache-Control': MAPPING_CACHE_CONTROL } })
    if (
      mapping.imageAvailable === false
      && mapping.imageCheckedAt
      && Date.now() - mapping.imageCheckedAt.getTime() < 24 * 60 * 60 * 1000
    ) {
      return new NextResponse(null, { status: 404, headers: { 'Cache-Control': MAPPING_CACHE_CONTROL } })
    }

    return NextResponse.redirect(
      new URL(`/api/player-images/sleeper/${encodeURIComponent(mapping.sleeperPlayerId)}`, request.url),
      { status: 307, headers: { 'Cache-Control': MAPPING_CACHE_CONTROL } },
    )
  } catch (error) {
    console.error(`Failed to resolve Sleeper player photo mapping for ${playerId}:`, describeSleeperPhotoMappingError(error))
    return NextResponse.json(
      { error: 'Sleeper player photo mapping is temporarily unavailable.' },
      { status: 503, headers: { 'Cache-Control': MAPPING_CACHE_CONTROL } },
    )
  }
}
