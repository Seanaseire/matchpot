import type { NextRequest } from 'next/server'

import { auth } from '@/lib/auth'
import { nearestPaints } from '@/server/palette'
import { ownedForSession } from '@/server/queries/collection'
import { getCatalogue } from '@/server/queries/paints'
import { clientAddress, RATE_LIMITS, rateLimitResponse, takeRateLimits } from '@/server/rate-limit'

const MAX_EXCLUDE = 20

/**
 * The nearest paints to one palette colour:
 * GET /api/palette/nearest?id=<paint>&exclude=<ids>&b=<brands>&xb=<left-out brands>&own=1
 * `exclude` is the rest of the palette. With own=1, only the caller's collection is used.
 */
export async function GET(request: NextRequest) {
  const rule = RATE_LIMITS.nearestIp
  const limited = await takeRateLimits([{ scope: 'nearest:ip', identity: clientAddress(request.headers), ...rule }])
  if (!limited.allowed) return rateLimitResponse(limited)

  const q = request.nextUrl.searchParams
  const catalogue = await getCatalogue()
  const paint = catalogue.byId.get(q.get('id') ?? '')
  if (!paint) return Response.json({ nearest: [] }, { status: 404 })

  const list = (name: string) => (q.get(name) ?? '').split(',').filter(Boolean).slice(0, MAX_EXCLUDE)
  const owned = q.get('own') === '1' ? await ownedForSession(await auth()) : null
  return Response.json({
    nearest: nearestPaints(catalogue, paint, { brands: list('b'), excludeBrands: list('xb'), owned, exclude: list('exclude') }),
  })
}
