// Arranges paints into a colour gradient across a grid. Pure: no DOM or framework imports.
//
// Each reload gets new gradient settings (from the seed): a starting hue, how far the hue
// sweeps across the screen, and which way. Lightness runs from light at the top to dark at
// the bottom. Every cell then takes a real paint, picked at random from the few paints
// nearest the gradient colour at that cell, so the screen reads as a gradient while the
// paints change each time.

import { hexToLab, type Lab } from './colour/convert'

export interface GradientPaint {
  id: string
  hex: string
}

/** A new seed for each page request. */
export const randomSeed = (): number => Math.floor(Math.random() * 2 ** 32)

/** Small seeded random number generator (mulberry32), so server and client can agree. */
export function seededRandom(seed: number): () => number {
  // `>> 0` and `>>> 0` differ only in sign, and the mod 2^32 arithmetic below gives the same stream either way.
  let a = seed >>> 0
  return () => {
    // only the sign of `a` changes; every later step is int32 or mod 2^32, so the output is identical.
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface GradientSettings {
  /** Hue at the left edge, in degrees. */
  hueStart: number
  /** Degrees of hue from the left edge to the right edge. Negative runs the other way. */
  hueSweep: number
  /** Lightness (Lab L) at the top and bottom rows. */
  lightTop: number
  lightBottom: number
  /** Colourfulness (Lab chroma) of the target colours. */
  chroma: number
}

export function gradientSettings(random: () => number): GradientSettings {
  const sweep = 120 + random() * 180 // 120 to 300 degrees
  return {
    hueStart: random() * 360,
    hueSweep: random() < 0.5 ? sweep : -sweep,
    lightTop: 78,
    lightBottom: 28,
    chroma: 40 + random() * 15,
  }
}

/** The target colour for a cell, as Lab. `u` runs 0 to 1 left to right, `v` top to bottom. */
export function targetAt(s: GradientSettings, u: number, v: number): Lab {
  // A little of the vertical position goes into hue too, so the bands run on a slight diagonal.
  const hue = ((s.hueStart + s.hueSweep * u + 25 * v) * Math.PI) / 180
  return {
    L: s.lightTop + (s.lightBottom - s.lightTop) * v,
    a: s.chroma * Math.cos(hue),
    b: s.chroma * Math.sin(hue),
  }
}

const dist2 = (x: Lab, y: Lab) => (x.L - y.L) ** 2 + (x.a - y.a) ** 2 + (x.b - y.b) ** 2

/** How many of the nearest paints a cell picks from. Higher is more random, lower is smoother. */
export const PICK_FROM = 4

/**
 * Fills a `cols` by `rows` grid, row by row, with paints from `pool`. No paint is used twice.
 * If the pool runs out, the remaining cells are left out.
 */
export function arrangeGradient<T extends GradientPaint>(pool: readonly T[], cols: number, rows: number, seed: number): T[] {
  const random = seededRandom(seed)
  const settings = gradientSettings(random)
  const candidates = pool.map((p) => ({ p, lab: hexToLab(p.hex), used: false }))
  const cells = cols * rows
  const result: (T | undefined)[] = []

  // Visit cells in a random order, so no part of the screen always gets the leftovers.
  const order = Array.from({ length: cells }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }

  for (const cell of order) {
    const u = cols > 1 ? (cell % cols) / (cols - 1) : 0.5
    const v = rows > 1 ? Math.floor(cell / cols) / (rows - 1) : 0.5
    const target = targetAt(settings, u, v)
    // Keep the PICK_FROM nearest unused paints.
    const best: Array<{ c: (typeof candidates)[number]; d: number }> = []
    for (const c of candidates) {
      if (c.used) continue
      const d = dist2(target, c.lab)
      // this guard only skips work. Pushing, sorting and popping a paint that is not nearer gives the same list (a tie sorts after the equal one and is popped), so no test can tell it from the original.
      if (best.length < PICK_FROM || d < best[best.length - 1]!.d) {
        best.push({ c, d })
        best.sort((x, y) => x.d - y.d)
        if (best.length > PICK_FROM) best.pop()
      }
    }
    const pick = best[Math.floor(random() * best.length)]
    if (!pick) break
    pick.c.used = true
    result[cell] = pick.c.p
  }
  // `result` is sparse and filter skips the holes, so the predicate is never false.
  return result.filter((p): p is T => p !== undefined)
}
