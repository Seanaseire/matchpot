import { deltaE2000 } from './ciede2000'
import { hexToLab, type Lab } from './convert'
import { lightnessIndex, lightnessRange, lightnessSpan } from './lightness-index'

export interface Paint {
  id: string
  brand: string
  range: string | null
  name: string
  code: string | null
  hex: string
  /** Null when unknown. Unknown never counts as a mismatch. */
  finish: string | null
  /** Null when unknown. Unknown never counts as a mismatch. */
  type: string | null
}

export interface PaintWithLab extends Paint {
  lab: Lab
}

export interface MatchThresholds {
  /** At or below this CIEDE2000 difference, a paint is an exact match. */
  exactMax: number
  /** Above exactMax and at or below this, a paint is a close match. Above it, not shown. */
  closeMax: number
}

/**
 * Set in phase 1 from data/calibration/humbrol-tamiya.md and scripts/list-sizes.ts.
 * - exactMax 2: about the smallest difference a trained eye sees side by side. It also absorbs
 *   rounding in the source hex values.
 * - closeMax 8: a median of 14 close matches per paint over 1,591 paints, and only 15 paints
 *   with no match at all. At 5, 177 paints had none. At 10, lists grew to a median of 25.
 * Revisit once the colour data is checked against real paints.
 */
export const DEFAULT_THRESHOLDS: MatchThresholds = { exactMax: 2, closeMax: 8 }

export interface MatchOptions {
  thresholds?: MatchThresholds
  /** Leave out paints from the same brand as the target. Default true. */
  otherBrandsOnly?: boolean
  /** Maximum close matches returned. Exact matches are never cut. Default no limit. */
  closeLimit?: number
}

export interface Match {
  paint: PaintWithLab
  distance: number
}

export interface MatchResult {
  exact: Match[]
  close: Match[]
}

export function withLab(paint: Paint): PaintWithLab {
  return { ...paint, lab: hexToLab(paint.hex) }
}

/** Types that can stand in for each other. Anything else only matches its own type. */
const TYPE_GROUP: Record<string, string> = { paint: 'opaque', primer: 'opaque' }

/** Unknown never counts as a mismatch. */
function typesCompatible(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return true
  return (TYPE_GROUP[a] ?? a) === (TYPE_GROUP[b] ?? b)
}

/**
 * Metallic and non-metallic never match. Matt, satin and gloss do: a varnish can change
 * the sheen, but not the colour. Unknown never counts as a mismatch.
 */
function finishesCompatible(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return true
  return (a === 'metallic') === (b === 'metallic')
}

/** Whether `candidate` can stand in for `base`: a compatible type and finish. */
export function compatible(base: Paint, candidate: Paint): boolean {
  return typesCompatible(base.type, candidate.type) && finishesCompatible(base.finish, candidate.finish)
}

export interface Target {
  lab: Lab
  /** Set when the target is a paint. Left out for a bare hex search. */
  paint?: Paint
}

const byDistance = (a: Match, b: Match) => a.distance - b.distance || a.paint.id.localeCompare(b.paint.id)

/**
 * Ranks paints by how close they are to the target colour.
 * The result lists exact matches first and then close matches, each sorted closest first.
 * For a paint target, paints of an incompatible type (a wash for a paint) or finish
 * (metallic for non-metallic) are left out.
 *
 * Nothing past `closeMax` is ever returned, so only paints near the target in lightness are
 * looked at (src/lib/colour/lightness-index.ts). The result is sorted by distance and then id,
 * so it does not depend on the order they were looked at in.
 */
export function findMatches(
  target: Target,
  paints: readonly PaintWithLab[],
  options: MatchOptions = {},
): MatchResult {
  const { exactMax, closeMax } = options.thresholds ?? DEFAULT_THRESHOLDS
  const otherBrandsOnly = options.otherBrandsOnly ?? true
  const exact: Match[] = []
  const close: Match[] = []

  const index = lightnessIndex(paints)
  const { from, to } = lightnessRange(index, target.lab.L, lightnessSpan(closeMax))
  for (let i = from; i < to; i++) {
    const paint = index.paints[i]!
    if (target.paint) {
      if (paint.id === target.paint.id) continue
      if (otherBrandsOnly && paint.brand === target.paint.brand) continue
      if (!compatible(target.paint, paint)) continue
    }
    const distance = deltaE2000(target.lab, paint.lab)
    if (distance <= exactMax) exact.push({ paint, distance })
    else if (distance <= closeMax) close.push({ paint, distance })
  }

  exact.sort(byDistance)
  close.sort(byDistance)
  return {
    exact,
    // slice(0, undefined) keeps everything, so no limit needs no special case.
    close: close.slice(0, options.closeLimit),
  }
}

export interface Fallbacks {
  /** The nearest paints that could stand in, however far away. */
  nearest: Match[]
  /** Paints of another type (an opaque paint for a wash) within the close limit. Finish rules still apply. */
  otherType: Match[]
}

/**
 * For a paint with no matches: the nearest paints of a compatible type, past the close limit,
 * and paints of the same colour but another type. Other brands only, like findMatches.
 *
 * `nearest` has no distance limit, so this reads the whole catalogue rather than a lightness
 * window. It only runs for a paint with no matches at all, which is a handful of paints.
 */
export function findFallbacks(paint: PaintWithLab, paints: readonly PaintWithLab[], { limit = 5, closeMax = DEFAULT_THRESHOLDS.closeMax } = {}): Fallbacks {
  const nearest: Match[] = []
  const otherType: Match[] = []
  for (const p of paints) {
    if (p.brand === paint.brand || !finishesCompatible(paint.finish, p.finish)) continue
    const distance = deltaE2000(paint.lab, p.lab)
    if (typesCompatible(paint.type, p.type)) nearest.push({ paint: p, distance })
    else if (distance <= closeMax) otherType.push({ paint: p, distance })
  }
  return { nearest: nearest.sort(byDistance).slice(0, limit), otherType: otherType.sort(byDistance).slice(0, limit) }
}

/** Types that are see-through, so their colour depends on what is under them. */
export const TRANSPARENT_TYPES: ReadonlySet<string> = new Set(['wash', 'contrast', 'glaze', 'ink'])

/**
 * Identifies a paint as a product, ignoring which range or pot size it is sold in. The source
 * lists some paints twice, once per range ("Mephiston Red" in Citadel Base and in Air), and the
 * second copy is not an alternative to the first, so lists that offer alternatives show each
 * product once.
 *
 * Keyed on the brand's id rather than its name: the id is the brand's identity (it is what URLs
 * and filters use), while the name is display text. `Brand.name` is unique, so the two give the
 * same grouping; the id is just the more honest thing to key on.
 *
 * Both callers that dedupe this way use it, so they cannot drift apart: `nearestPaints` in
 * src/server/palette.ts and `checkCollection` in src/lib/collection-check.ts.
 */
export function productKey(paint: { brand: string; name: string }): string {
  // keys are only ever compared with other keys built here, so folding to upper case instead of lower case gives the same grouping.
  return `${paint.brand}\u0000${paint.name.toLowerCase()}`
}
