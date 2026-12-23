import 'server-only'

import { hexToLab } from '@/lib/colour/convert'
import { generatePalette } from '@/lib/colour/palette'
import { findHarmonies, type Harmony, type HarmonyId } from '@/lib/colour/harmony'
import { findMatches, productKey } from '@/lib/colour/match'
import { randomSeed } from '@/lib/gradient'
import { parsePaletteQuery, type PaletteQuery } from '@/lib/palette-url'
import type { SearchablePaint } from '@/lib/search'
import type { Catalogue } from '@/server/queries/paints'

type Params = Record<string, string | string[] | undefined>

/** What the palette board needs for each colour. */
export interface BoardSlot {
  id: string
  name: string
  brandName: string
  code: string | null
  hex: string
  type: string | null
  finish: string | null
  locked: boolean
}

export interface BoardPalette {
  slots: BoardSlot[]
  /** The harmony used, which matters when the choice was "any". */
  made: HarmonyId | null
}

export function readPaletteQuery(catalogue: Catalogue, params: Params): PaletteQuery {
  const brandIds = new Set(catalogue.brands.map((b) => b.id))
  return parsePaletteQuery(params, { paint: (id) => catalogue.byId.has(id), brand: (id) => brandIds.has(id) })
}

const toSlot = (p: SearchablePaint, locked: boolean): BoardSlot => ({
  id: p.id,
  name: p.name,
  brandName: p.brandName,
  code: p.code,
  hex: p.hex,
  type: p.type,
  finish: p.finish,
  locked,
})

/**
 * The colour a new palette from a paint page starts with: the paint's complementary pick, the
 * same one its harmonies section shows. A near-grey has no harmonies, so it gets the
 * generator's complementary choice instead (with a fixed seed, so the preview and the save agree).
 *
 * Pass `harmonies` when the caller has already worked them out (the paint page gets them from
 * `compare`), since finding them walks the catalogue once per harmony slot.
 */
export function complementOf(
  catalogue: Catalogue,
  paint: SearchablePaint,
  harmonies?: Harmony<SearchablePaint>[] | null,
): SearchablePaint | null {
  const found = harmonies === undefined ? findHarmonies({ lab: paint.lab, paint }, catalogue.paints) : harmonies
  // complementary is always the first harmony in HARMONIES, so `true` (match any harmony) finds the same one. The `false` mutant goes with it, but the ArrowFunction mutant that does the same is killed.
  const pick = found?.find((h) => h.id === 'complementary')?.picks[0]
  if (pick) return pick.paint
  const built = generatePalette({ paints: catalogue.paints, harmony: 'complementary', brands: [], seed: 1, from: paint, locked: new Map(), size: 2 })
  // Slot 0 is the starting paint, which is in `used`, so slot 1 is never the paint itself.
  return built.slots[1]?.paint ?? null
}

/** Nearest paints shown for one palette colour, at most. */
export const NEAREST_MAX = 5

export type NearestPaint = BoardSlot & { distance: number }

/**
 * The paints nearest to one palette colour, to compare it with: any brand, a compatible type
 * and finish, within the close-match limit, closest first. Paints already in the palette are
 * left out, and the generator's brand and "my paints" choices apply.
 */
export function nearestPaints(
  catalogue: Catalogue,
  paint: SearchablePaint,
  options: {
    brands: readonly string[]
    excludeBrands?: readonly string[]
    owned: ReadonlySet<string> | null
    exclude: readonly string[]
  },
): NearestPaint[] {
  const brands = new Set(options.brands)
  const excludedBrands = new Set(options.excludeBrands)
  const exclude = new Set(options.exclude)
  // The same paint in another range or pot size ("Mephiston Red" in Citadel Base and Air) is
  // not an alternative, so leave out the paint's own brand and name, and show each one once.
  const seen = new Set([productKey(paint)])
  const { exact, close } = findMatches({ lab: paint.lab, paint }, catalogue.paints, { otherBrandsOnly: false })
  return [...exact, ...close]
    .map((m) => ({ ...m, paint: m.paint as SearchablePaint }))
    .filter(({ paint: p }) => !exclude.has(p.id) && (brands.size === 0 || brands.has(p.brand)) && !excludedBrands.has(p.brand) && (!options.owned || options.owned.has(p.id)))
    .filter(({ paint: p }) => !seen.has(productKey(p)) && Boolean(seen.add(productKey(p))))
    .slice(0, NEAREST_MAX)
    .map((m) => ({ ...toSlot(m.paint, false), distance: Math.round(m.distance * 10) / 10 }))
}

/** The palette given in the query (a shared link), without building anything. */
export function shownPalette(catalogue: Catalogue, q: PaletteQuery): BoardPalette {
  return {
    slots: q.paints.map((id, i) => toSlot(catalogue.byId.get(id)!, q.locked.includes(i))),
    made: q.made ?? (q.harmony === 'any' || q.harmony === 'random' ? null : q.harmony),
  }
}

/**
 * Builds a new palette for the query, keeping locked slots, and starting from `from` or `hex`.
 * With `own` and a collection, new colours come only from the paints in `owned`.
 * Null if the chosen brands (or owned paints) are too few for a full palette.
 */
export function buildPalette(catalogue: Catalogue, q: PaletteQuery, owned: ReadonlySet<string> | null = null): BoardPalette | null {
  const palette = generatePalette({
    paints: q.own && owned ? catalogue.paints.filter((p) => owned.has(p.id)) : catalogue.paints,
    harmony: q.harmony,
    brands: q.brands,
    excludeBrands: q.excludeBrands,
    seed: q.gen ?? randomSeed(),
    from: q.from ? catalogue.byId.get(q.from) : undefined,
    hex: q.hex ? hexToLab(`#${q.hex}`) : undefined,
    locked: new Map(q.locked.map((i) => [i, catalogue.byId.get(q.paints[i]!)!])),
    size: q.size,
  })
  if (palette.slots.length < q.size) return null
  return { slots: palette.slots.map((s) => toSlot(s.paint, s.locked)), made: palette.harmony }
}
