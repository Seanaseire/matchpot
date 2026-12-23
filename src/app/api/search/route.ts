import type { NextRequest } from 'next/server'

import { brandsOf, searchBrands } from '@/lib/brands'
import { MAX_QUERY_LENGTH, search } from '@/lib/search'
import { getCatalogue } from '@/server/queries/paints'
import { clientAddress, RATE_LIMITS, rateLimitResponse, takeRateLimits } from '@/server/rate-limit'

/**
 * Suggestions for the search box: GET /api/search?q=... With brands=1 (the main search box), brands
 * that the query names come first, then the paints.
 */
export async function GET(request: NextRequest) {
  const rule = RATE_LIMITS.searchIp
  const limited = await takeRateLimits([{ scope: 'search:ip', identity: clientAddress(request.headers), ...rule }])
  if (!limited.allowed) return rateLimitResponse(limited)

  const q = (request.nextUrl.searchParams.get('q') ?? '').slice(0, MAX_QUERY_LENGTH)
  const { paints } = await getCatalogue()
  const brands = request.nextUrl.searchParams.get('brands') === '1' ? searchBrands(brandsOf(paints), q) : []
  const found = search(paints, q, 8 - brands.length).map((s) =>
    s.kind === 'colour'
      ? { kind: 'colour' as const, hex: s.hex }
      : {
          kind: 'paint' as const,
          id: s.paint.id,
          name: s.paint.name,
          code: s.paint.code,
          brand: s.paint.brandName,
          range: s.paint.range,
          hex: s.paint.hex,
          type: s.paint.type,
          finish: s.paint.finish,
        },
  )
  const results = [...brands.map((b) => ({ kind: 'brand' as const, id: b.id, name: b.name, count: b.count })), ...found]
  return Response.json(
    { results },
    {
      headers: {
        // The same query gives the same answer until the catalogue reloads, which it checks for
        // every two minutes (src/server/queries/paints.ts), and the answer holds nothing about
        // the viewer. So the CDN may serve it to everyone, and may keep serving a slightly old
        // one while it fetches a fresh one.
        'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120',
      },
    },
  )
}
