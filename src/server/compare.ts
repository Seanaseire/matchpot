import 'server-only'

import type { Lab } from '@/lib/colour/convert'
import { findHarmonies, type Harmony } from '@/lib/colour/harmony'
import { findFallbacks, findMatches, type Fallbacks, type MatchResult } from '@/lib/colour/match'
import { availableKinds, matchesKind, parseKind, type MatchKind } from '@/lib/match-kind'
import type { SearchablePaint } from '@/lib/search'
import type { Catalogue } from '@/server/queries/paints'

/** Close matches shown on a comparison page. Exact matches are never cut. */
export const CLOSE_LIMIT = 30

export interface Comparison {
  result: MatchResult
  closeTotal: number
  /** Brands offered in the filter: those with at least one match, with how many. A paint's own brand is left out. */
  brands: Array<{ id: string; name: string; count: number }>
  /** The brand filter in use, or null. Unknown values in the URL are ignored. */
  activeBrand: string | null
  /** Colour harmonies, from all brands. Null for a near-grey. The brand filter does not apply. */
  harmonies: Harmony<SearchablePaint>[] | null
  /** Whether only owned paints are shown. Only possible with a collection. */
  ownedOnly: boolean
  /** Matches the viewer owns, across all brands. Null without an account. */
  ownedCount: number | null
  /** Type filters worth offering for this list (only or no metallics, washes). May be empty. */
  kinds: MatchKind[]
  /** The type filter in use, or null. */
  activeKind: MatchKind | null
  /** For a paint with no matches at all: the nearest of its type, and the same colour in another type. */
  fallbacks: Fallbacks | null
}

export interface Ownership {
  /** Paint ids in the viewer's collection. */
  owned: ReadonlySet<string>
  /** The "own" query value: "1" shows only owned paints. */
  ownParam: string | string[] | undefined
}

export function compare(
  catalogue: Catalogue,
  target: { lab: Lab; paint?: SearchablePaint },
  brandParam: string | string[] | undefined,
  ownership: Ownership | null = null,
  kindParam?: string | string[],
): Comparison {
  // Match against every brand first, so the filter only offers brands that have a match.
  // Close matches past CLOSE_LIMIT count too, since filtering can bring them into view.
  const every = findMatches(target, catalogue.paints)
  const owned = ownership?.owned
  // Only called when there is a collection (ownedCount and ownedOnly both need one).
  const isOwned = (m: { paint: { id: string } }) => owned!.has(m.paint.id)
  const ownedCount = owned ? every.exact.filter(isOwned).length + every.close.filter(isOwned).length : null
  // "Only paints I own" applies first, then the type filter, then the brand filter, so each
  // filter's choices and counts reflect the ones before it.
  const ownedOnly = ownership?.ownParam === '1'
  const mine = ownedOnly ? { exact: every.exact.filter(isOwned), close: every.close.filter(isOwned) } : every
  const kinds = availableKinds([...mine.exact, ...mine.close].map((m) => m.paint))
  const activeKind = parseKind(kindParam, kinds)
  const all = activeKind
    ? { exact: mine.exact.filter((m) => matchesKind(m.paint, activeKind)), close: mine.close.filter((m) => matchesKind(m.paint, activeKind)) }
    : mine
  const counts = new Map<string, number>()
  for (const m of [...all.exact, ...all.close]) counts.set(m.paint.brand, (counts.get(m.paint.brand) ?? 0) + 1)
  // A paint's own brand is never counted: findMatches leaves it out for a paint target.
  const brands = catalogue.brands
    .filter((b) => counts.has(b.id))
    .map((b) => ({ ...b, count: counts.get(b.id)! }))

  const requested = typeof brandParam === 'string' ? brandParam : null
  const activeBrand = brands.some((b) => b.id === requested) ? requested : null
  const full = activeBrand
    ? { exact: all.exact.filter((m) => m.paint.brand === activeBrand), close: all.close.filter((m) => m.paint.brand === activeBrand) }
    : all
  return {
    result: { exact: full.exact, close: full.close.slice(0, CLOSE_LIMIT) },
    closeTotal: full.close.length,
    brands,
    activeBrand,
    harmonies: findHarmonies(target, catalogue.paints),
    ownedOnly,
    ownedCount,
    kinds,
    activeKind,
    // Only when nothing matched before any filter, so it never stands in for a filtered list.
    fallbacks: target.paint && every.exact.length + every.close.length === 0 ? findFallbacks(target.paint, catalogue.paints) : null,
  }
}
