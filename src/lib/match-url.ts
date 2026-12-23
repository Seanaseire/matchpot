// URLs for the match list on paint and colour pages. Pure.

export interface MatchFilters {
  brand?: string | null
  /** "Only paints I own". */
  own?: boolean
  /** The type filter (match-kind.ts), for example "no-wash". */
  kind?: string | null
}

/** A match page URL with the brand, type and "only paints I own" filters. */
export function matchesHref(basePath: string, { brand = null, own = false, kind = null }: MatchFilters): string {
  const q = [brand ? `brand=${encodeURIComponent(brand)}` : null, kind ? `kind=${encodeURIComponent(kind)}` : null, own ? 'own=1' : null]
    .filter(Boolean)
    .join('&')
  return q ? `${basePath}?${q}` : basePath
}
