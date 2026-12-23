// A lightness-ordered view of the catalogue, so colour searches can skip most of it. Pure.
//
// CIEDE2000 expands to sqrt(l^2 + c^2 + h^2 + rT*c*h) where l = dL/sL. Because rC is at most 2,
// rT is never below -2, so c^2 + h^2 + rT*c*h >= (|c| - |h|)^2 >= 0 and the whole expression is
// never below |l|. And sL = 1 + 0.015*(Lbar-50)^2 / sqrt(20 + (Lbar-50)^2) peaks at SL_MAX when
// the mean lightness is 0 or 100. So:
//
//     deltaE2000(a, b) >= |a.L - b.L| / SL_MAX
//
// Two colours far apart in lightness therefore cannot be close in CIEDE2000, and a search that
// only wants near colours can ignore them. Checked against deltaE2000 on 400,000 random pairs.
//
// The index is worked out once per catalogue load and kept against the array itself, the same
// way brandsOf does it (src/lib/brands.ts): the catalogue array is replaced when it reloads, so
// a WeakMap entry for the old one goes with it.

import { deltaE2000 } from './ciede2000'
import type { Lab } from './convert'
import type { PaintWithLab } from './match'

/** The largest sL can be, at a mean lightness of 0 or 100. */
export const SL_MAX = 1 + (0.015 * 50 ** 2) / Math.sqrt(20 + 50 ** 2)

/** How far apart in lightness two colours can be and still differ by at most `distance`. */
export const lightnessSpan = (distance: number): number => distance * SL_MAX

export interface LightnessIndex<P> {
  /** Every paint, by lightness, lowest first. */
  paints: readonly P[]
  /** `paints[i].lab.L`, for comparing without following the object. */
  lightness: Float64Array
  /** Where `paints[i]` sat in the array handed in, so ties can keep that order. */
  position: Int32Array
}

const indexes = new WeakMap<readonly PaintWithLab[], LightnessIndex<PaintWithLab>>()

export function lightnessIndex<P extends PaintWithLab>(paints: readonly P[]): LightnessIndex<P> {
  const known = indexes.get(paints)
  if (known) return known as LightnessIndex<P>
  const order = paints.map((paint, at) => ({ paint, at })).sort((a, b) => a.paint.lab.L - b.paint.lab.L || a.at - b.at)
  const index: LightnessIndex<P> = {
    paints: order.map((o) => o.paint),
    lightness: Float64Array.from(order, (o) => o.paint.lab.L),
    position: Int32Array.from(order, (o) => o.at),
  }
  indexes.set(paints, index)
  return index
}

/** The first position whose lightness is at or above `value`, or the length if none is. */
export function lowerBound(lightness: Float64Array, value: number): number {
  let lo = 0
  let hi = lightness.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (lightness[mid]! < value) lo = mid + 1
    else hi = mid
  }
  return lo
}

/**
 * The paints whose lightness is within `span` of `L`, as a half-open range `[from, to)` into
 * `index.paints`. Both ends are inclusive of an exact match, so a paint exactly `span` away is
 * kept: at the limit its difference can equal the threshold, which callers accept.
 */
export function lightnessRange<P>(index: LightnessIndex<P>, L: number, span: number): { from: number; to: number } {
  const from = lowerBound(index.lightness, L - span)
  // The first paint past the top of the window; lowerBound is the first at or above it, so step
  // on past any sitting exactly on the edge.
  let to = lowerBound(index.lightness, L + span)
  while (to < index.lightness.length && index.lightness[to] === L + span) to++
  return { from, to }
}

/**
 * The paint closest to `target` that `allow` accepts, or null. Walks outward from the target's
 * own lightness and stops once the remaining paints are too far apart in lightness to beat the
 * closest found so far, which is usually after a small part of the catalogue.
 *
 * Among equally close paints the first in the array handed in wins, which is what a plain scan
 * of that array would give.
 */
export function nearestInIndex<P extends PaintWithLab>(
  target: Lab,
  index: LightnessIndex<P>,
  allow: (paint: P) => boolean,
): { paint: P; distance: number } | null {
  const { paints, lightness, position } = index
  const start = lowerBound(lightness, target.L)
  let below = start - 1
  let above = start
  let best: { paint: P; distance: number; at: number } | null = null

  for (;;) {
    const gapBelow = below >= 0 ? target.L - lightness[below]! : Infinity
    const gapAbove = above < paints.length ? lightness[above]! - target.L : Infinity
    const gap = Math.min(gapBelow, gapAbove)
    if (gap === Infinity) break
    // Everything left is at least this far apart in lightness, so none of it can win.
    if (best && gap / SL_MAX > best.distance) break

    const takeBelow = gapBelow <= gapAbove
    const at = takeBelow ? below : above
    const paint = paints[at]!
    if (takeBelow) below--
    else above++

    if (!allow(paint)) continue
    const distance = deltaE2000(target, paint.lab)
    if (!best || distance < best.distance || (distance === best.distance && position[at]! < best.at)) {
      best = { paint, distance, at: position[at]! }
    }
  }
  return best ? { paint: best.paint, distance: best.distance } : null
}
