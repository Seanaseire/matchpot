import 'server-only'

import { db } from '@/lib/db'
import type { SearchablePaint } from '@/lib/search'
import { createVersionedCache } from '@/lib/versioned-cache'

export interface Catalogue {
  paints: SearchablePaint[]
  byId: Map<string, SearchablePaint>
  brands: Array<{ id: string; name: string }>
}

// The whole catalogue is a few thousand rows, so it is held in memory and matched in code.
// Every CHECK_MS, one tiny query asks whether the data has changed, and the catalogue is only
// reloaded if it has. Each server instance keeps its own copy.
const CHECK_MS = 2 * 60 * 1000

/**
 * A fingerprint that changes whenever the catalogue would: the number of paints and their
 * latest update, the number of ranges, and the brand names and aliases. Prisma sets
 * `updatedAt` on every create and update, so a reseed or an approved change moves it.
 * No user input, so there is nothing to bind.
 */
async function loadVersion(): Promise<string> {
  const rows = await db.$queryRaw<Array<{ version: string }>>`
    SELECT concat_ws(':',
      (SELECT count(*) FROM "Paint"),
      (SELECT max("updatedAt") FROM "Paint"),
      (SELECT count(*) FROM "Range"),
      (SELECT md5(string_agg(id || '=' || name || '=' || array_to_string(aliases, ','), '|' ORDER BY id)) FROM "Brand")
    ) AS version`
  // The query always returns one row (concat_ws of counts).
  return rows[0]!.version
}

/**
 * Three queries, with only the columns the pages use. One repeatable-read transaction, so all
 * three see the same moment: a reseed between them cannot give a paint whose brand or range
 * was not read. The foreign keys then guarantee every paint's brand and range are there.
 */
async function loadCatalogue(): Promise<Catalogue> {
  const [brandRows, rangeRows, paintRows] = await db.$transaction(
    [
      db.brand.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, aliases: true } }),
      db.range.findMany({ select: { id: true, name: true } }),
      db.paint.findMany({
        orderBy: { id: 'asc' },
        select: {
          id: true,
          brandId: true,
          rangeId: true,
          name: true,
          code: true,
          hex: true,
          labL: true,
          labA: true,
          labB: true,
          finish: true,
          type: true,
          containers: true,
        },
      }),
    ],
    { isolationLevel: 'RepeatableRead' },
  )
  const brandById = new Map(brandRows.map((b) => [b.id, b]))
  const rangeName = new Map(rangeRows.map((r) => [r.id, r.name]))

  const paints: SearchablePaint[] = paintRows.map((r) => {
    const brand = brandById.get(r.brandId)!
    return {
      id: r.id,
      brand: r.brandId,
      brandName: brand.name,
      brandAliases: brand.aliases,
      range: r.rangeId === null ? null : rangeName.get(r.rangeId)!,
      name: r.name,
      code: r.code,
      hex: r.hex,
      finish: r.finish,
      type: r.type,
      containers: r.containers,
      lab: { L: r.labL, a: r.labA, b: r.labB },
    }
  })
  return {
    paints,
    byId: new Map(paints.map((p) => [p.id, p])),
    brands: brandRows.map(({ id, name }) => ({ id, name })),
  }
}

const cache = createVersionedCache({ loadVersion, loadValue: loadCatalogue, checkEveryMs: CHECK_MS })

export function getCatalogue(): Promise<Catalogue> {
  return cache.get()
}

/** Call after adding or changing paints, so this server sees them on its next request. */
export function recheckCatalogue(): void {
  cache.expire()
}
