// Brands as the search box and the brand pages see them. Pure: takes the paints as an argument.

import { asHexQuery, fold, MAX_QUERY_LENGTH, type SearchablePaint } from './search'

export interface BrandSummary {
  id: string
  name: string
  /** Other names for the brand, for example "Games Workshop" for Citadel. */
  aliases: string[]
  /** How many paints it has in the catalogue. */
  count: number
}

/** The most brands the search box suggests at once. */
export const BRAND_SUGGESTIONS = 3

const summaries = new WeakMap<readonly SearchablePaint[], BrandSummary[]>()

/**
 * Every brand that has paints, with how many, by name. The catalogue array is replaced when it
 * reloads, so the result is kept against it and worked out once per load.
 */
export function brandsOf(paints: readonly SearchablePaint[]): BrandSummary[] {
  const known = summaries.get(paints)
  if (known) return known
  const byId = new Map<string, BrandSummary>()
  for (const p of paints) {
    const brand = byId.get(p.brand)
    if (brand) brand.count++
    else byId.set(p.brand, { id: p.brand, name: p.brandName, aliases: p.brandAliases, count: 1 })
  }
  const list = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
  summaries.set(paints, list)
  return list
}

/**
 * Brands the query could be naming: the whole query appears in the brand's name, id or one of
 * its other names. Those that start with it come first. Needs two letters, and a hex colour is
 * never a brand. At most `limit` are returned.
 */
export function searchBrands(brands: readonly BrandSummary[], query: string, limit = BRAND_SUGGESTIONS): BrandSummary[] {
  const raw = query.trim().slice(0, MAX_QUERY_LENGTH)
  if (raw.length < 2 || asHexQuery(raw)) return []
  const q = fold(raw)
  const rank = (b: BrandSummary): number | null => {
    const names = [b.name, b.id, ...b.aliases].map(fold)
    if (names.some((n) => n.startsWith(q))) return 0
    return names.some((n) => n.includes(q)) ? 1 : null
  }
  return brands
    .map((brand) => ({ brand, r: rank(brand) }))
    .filter((x): x is { brand: BrandSummary; r: number } => x.r !== null)
    .sort((a, b) => a.r - b.r || a.brand.name.localeCompare(b.brand.name))
    .slice(0, limit)
    .map((x) => x.brand)
}

export interface BrandSection {
  /** The range's name, or null for paints with no range. */
  range: string | null
  paints: SearchablePaint[]
}

const natural = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })

/**
 * One brand's paints by range, ranges by name (paints with no range last), and within a range
 * by code, then name, with codes in number order ("2" before "10").
 */
export function brandSections(paints: readonly SearchablePaint[]): BrandSection[] {
  const byRange = new Map<string | null, SearchablePaint[]>()
  for (const p of paints) {
    const list = byRange.get(p.range)
    if (list) list.push(p)
    else byRange.set(p.range, [p])
  }
  return [...byRange.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : natural(a, b)))
    .map(([range, list]) => ({ range, paints: [...list].sort((a, b) => natural(a.code ?? '', b.code ?? '') || natural(a.name, b.name)) }))
}
