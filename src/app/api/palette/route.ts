import type { NextRequest } from 'next/server'

import { auth } from '@/lib/auth'
import { buildPalette, readPaletteQuery } from '@/server/palette'
import { ownedForSession } from '@/server/queries/collection'
import { getCatalogue } from '@/server/queries/paints'
import { clientAddress, RATE_LIMITS, rateLimitResponse, takeRateLimits } from '@/server/rate-limit'

/**
 * Builds a new palette: GET /api/palette?<palette query>. Locked slots in the query are kept.
 * With own=1, new colours come from the caller's collection (read from their session).
 * Returns { palette: null } when the chosen brands or owned paints are too few.
 */
export async function GET(request: NextRequest) {
  const rule = RATE_LIMITS.paletteIp
  const limited = await takeRateLimits([{ scope: 'palette:ip', identity: clientAddress(request.headers), ...rule }])
  if (!limited.allowed) return rateLimitResponse(limited)

  const catalogue = await getCatalogue()
  const params = Object.fromEntries(request.nextUrl.searchParams)
  const q = readPaletteQuery(catalogue, params)
  const owned = q.own ? await ownedForSession(await auth()) : null
  return Response.json({ palette: buildPalette(catalogue, q, owned) })
}
