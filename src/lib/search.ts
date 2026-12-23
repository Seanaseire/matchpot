// Search over the paint list. Pure: takes the paints as an argument.

import { deltaE2000 } from './colour/ciede2000'
import { hexToLab, normaliseHex } from './colour/convert'
import { keepNearest } from './colour/keep-nearest'
import type { PaintWithLab } from './colour/match'

export const MAX_QUERY_LENGTH = 100

export interface SearchablePaint extends PaintWithLab {
  brandName: string
  /** Other names for the brand, for example "Games Workshop" for Citadel. */
  brandAliases: string[]
  /** What it is sold in, every format (src/lib/containers.ts). Empty when not checked yet. */
  containers?: string[]
}

export type Suggestion =
  | { kind: 'colour'; hex: string }
  | { kind: 'paint'; paint: SearchablePaint; distance?: number }

export const fold = (s: string) =>
  // fold is applied to both the query and the text, so folding to upper case instead of lower case gives the same comparisons.
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')

/**
 * A query counts as a colour when it starts with # ("#abc", "#a1b2c3") or is six hex digits.
 * Three letters without # ("bad", "add") are treated as words.
 */
export function asHexQuery(query: string): string | null {
  const q = query.trim()
  // Without a #, only six characters can be a colour; normaliseHex checks that they are hex.
  if (!q.startsWith('#') && q.length !== 6) return null
  return normaliseHex(q)
}

/** Text a paint can be found by: name, code, brand and its other names, range, finish and type. */
function haystack(p: SearchablePaint): string {
  return fold([p.name, p.code, p.brandName, ...p.brandAliases, p.brand, p.range, p.finish, p.type, p.hex].join(' '))
}

interface FoldedText {
  haystack: string
  name: string
  code: string | null
}

// Folding is the bulk of a search: nine fields joined, lower-cased, Unicode-normalised and
// stripped of accents, for every paint. None of it changes between catalogue loads, so it is
// worked out once and kept against the array itself, as brandsOf does (src/lib/brands.ts).
const folded = new WeakMap<readonly SearchablePaint[], FoldedText[]>()

function foldedText(paints: readonly SearchablePaint[]): FoldedText[] {
  const known = folded.get(paints)
  if (known) return known
  const text = paints.map((p) => ({ haystack: haystack(p), name: fold(p.name), code: p.code ? fold(p.code) : null }))
  folded.set(paints, text)
  return text
}

/** Lower is better. Every word of the query must appear somewhere, or the paint is left out. */
function score(text: FoldedText, q: string, words: string[]): number | null {
  if (!words.every((w) => text.haystack.includes(w))) return null
  const { name, code } = text
  if (code && code === q) return 0
  if (name.startsWith(q)) return 2
  if (code && code.startsWith(q)) return 3
  if (name.includes(q)) return 4
  return 5
}

/**
 * Suggestions for the search box.
 * - A hex value gives the colour itself first, then the nearest paints.
 * - Anything else matches every word against name, code, brand, range, finish and type.
 */
export function search(paints: readonly SearchablePaint[], query: string, limit = 8): Suggestion[] {
  const raw = query.trim().slice(0, MAX_QUERY_LENGTH)
  if (!raw) return []

  const hex = asHexQuery(raw)
  if (hex) {
    const lab = hexToLab(hex)
    const nearest = keepNearest<SearchablePaint>(limit - 1)
    for (const paint of paints) nearest.offer(paint, deltaE2000(lab, paint.lab))
    return [{ kind: 'colour', hex }, ...nearest.take().map((n) => ({ kind: 'paint' as const, paint: n.item, distance: n.distance }))]
  }

  const q = fold(raw)
  const words = q.match(/\S+/g) ?? []
  const text = foldedText(paints)
  const found: Array<{ paint: SearchablePaint; s: number }> = []
  for (let i = 0; i < paints.length; i++) {
    const s = score(text[i]!, q, words)
    if (s !== null) found.push({ paint: paints[i]!, s })
  }
  return found
    .sort((a, b) => a.s - b.s || a.paint.name.localeCompare(b.paint.name) || a.paint.brandName.localeCompare(b.paint.brandName))
    .slice(0, limit)
    .map((r) => ({ kind: 'paint' as const, paint: r.paint }))
}

/**
 * Picks `count` items at random without repeats. `random` is injectable for tests.
 * Shuffles positions rather than the items, so picking a few from the whole catalogue does not
 * copy it.
 */
export function pickRandom<T>(items: readonly T[], count: number, random: () => number = Math.random): T[] {
  const n = Math.min(count, items.length)
  // Only the positions that get moved are remembered, so this holds `n` entries, not items.length.
  const moved = new Map<number, number>()
  const at = (i: number) => moved.get(i) ?? i
  const picked: T[] = []
  // a run with i === n only swaps positions at index n or above, which the loop never reads.
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (items.length - i))
    const chosen = at(j)
    moved.set(j, at(i))
    picked.push(items[chosen]!)
  }
  return picked
}

/** Plain words for a CIEDE2000 distance, shown next to the number. */
export function closenessLabel(distance: number): string {
  if (distance <= 2) return 'Exact match'
  if (distance <= 4) return 'Very close'
  if (distance <= 8) return 'Close'
  // Only shown in the fallback list, when a paint has no matches of its type.
  return 'Not close'
}
