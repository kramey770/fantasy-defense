import { NextResponse } from 'next/server'
import {
  describeSleeperPhotoMappingError,
  recordSleeperPlayerImageAvailability,
} from '@/lib/db/sleeper-player-photo-mappings'
import { getSleeperImageContentType } from '@/lib/sleeper-player-images'

type RouteContext = { params: Promise<{ playerId: string }> }

const MAX_IMAGE_BYTES = 1_000_000
const IMAGE_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'

function unavailableImage() {
  return new NextResponse(null, {
    status: 404,
    headers: { 'Cache-Control': IMAGE_CACHE_CONTROL },
  })
}

async function recordAvailability(playerId: string, available: boolean) {
  try {
    await recordSleeperPlayerImageAvailability(playerId, available)
  } catch (error) {
    console.error(`Failed to update Sleeper player image availability for ${playerId}:`, describeSleeperPhotoMappingError(error))
  }
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { playerId } = await params
  if (!/^[A-Za-z0-9_-]+$/.test(playerId)) {
    return NextResponse.json({ error: 'Invalid Sleeper player ID.' }, { status: 400 })
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15_000)
  try {
    const response = await fetch(
      `https://sleepercdn.com/content/nfl/players/thumb/${encodeURIComponent(playerId)}.jpg`,
      { signal: controller.signal },
    )
    if (response.status === 403 || response.status === 404) {
      await recordAvailability(playerId, false)
      return unavailableImage()
    }
    if (!response.ok) {
      console.error(`Sleeper player image ${playerId} returned ${response.status}`)
      return NextResponse.json({ error: 'Sleeper player image is temporarily unavailable.' }, { status: 502 })
    }

    const declaredLength = Number(response.headers.get('content-length'))
    if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
      await recordAvailability(playerId, false)
      console.error(`Sleeper player image ${playerId} exceeded the size limit`)
      return NextResponse.json({ error: 'Sleeper player image exceeded the size limit.' }, { status: 502 })
    }

    const image = new Uint8Array(await response.arrayBuffer())
    if (!image.length || image.length > MAX_IMAGE_BYTES) {
      await recordAvailability(playerId, false)
      console.error(`Sleeper player image ${playerId} returned an invalid size`)
      return NextResponse.json({ error: 'Sleeper player image returned an invalid size.' }, { status: 502 })
    }
    const contentType = getSleeperImageContentType(image)
    if (!contentType) {
      await recordAvailability(playerId, false)
      console.error(`Sleeper player image ${playerId} returned unsupported image data`)
      return NextResponse.json({ error: 'Sleeper player image returned unsupported data.' }, { status: 502 })
    }
    await recordAvailability(playerId, true)

    return new NextResponse(image, {
      headers: {
        'Cache-Control': IMAGE_CACHE_CONTROL,
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Unknown network error'
    console.error(`Failed to load Sleeper player image ${playerId}:`, detail)
    return NextResponse.json({ error: 'Sleeper player image is temporarily unavailable.' }, { status: 502 })
  } finally {
    clearTimeout(timeout)
  }
}
