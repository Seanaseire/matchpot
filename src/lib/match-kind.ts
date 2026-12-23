// The type filter on match lists: only or no metallics, only or no washes. Pure.

export const MATCH_KINDS = ['metallic', 'no-metallic', 'wash', 'no-wash'] as const
export type MatchKind = (typeof MATCH_KINDS)[number]

export const MATCH_KIND_LABELS: Record<MatchKind, string> = {
  metallic: 'Only metallics',
  'no-metallic': 'No metallics',
  wash: 'Only washes',
  'no-wash': 'No washes',
}

interface Kinded {
  type: string | null
  finish: string | null
}

const isMetallic = (p: Kinded) => p.finish === 'metallic'
const isWash = (p: Kinded) => p.type === 'wash'

export function matchesKind(p: Kinded, kind: MatchKind): boolean {
  switch (kind) {
    case 'metallic':
      return isMetallic(p)
    case 'no-metallic':
      return !isMetallic(p)
    case 'wash':
      return isWash(p)
    case 'no-wash':
      return !isWash(p)
  }
}

/**
 * The filters worth offering for a list: a pair only when the list has some of that kind and
 * some not, so either choice changes what is shown.
 */
export function availableKinds(paints: readonly Kinded[]): MatchKind[] {
  let metallics = 0
  let washes = 0
  for (const p of paints) {
    if (isMetallic(p)) metallics++
    if (isWash(p)) washes++
  }
  return [
    ...(metallics > 0 && metallics < paints.length ? (['metallic', 'no-metallic'] as const) : []),
    ...(washes > 0 && washes < paints.length ? (['wash', 'no-wash'] as const) : []),
  ]
}

/** The kind from the URL, if it is one of `available`. Anything else is ignored. */
export function parseKind(param: string | string[] | undefined, available: readonly MatchKind[]): MatchKind | null {
  return typeof param === 'string' && (available as readonly string[]).includes(param) ? (param as MatchKind) : null
}
