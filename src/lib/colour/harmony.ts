// Colour harmonies, worked out on the LCh wheel and shown as real paints. Pure.
//
// LCh is Lab in polar form: lightness L, chroma C (colourfulness) and hue h. Rotating only h
// keeps lightness and colourfulness, so the colours of a harmony look evenly weighted.

import type { Lab } from './convert'
import { nearestInIndex, lightnessIndex } from './lightness-index'
import { compatible, type Paint, type PaintWithLab } from './match'

export interface Lch {
  L: number
  C: number
  /** Degrees, 0 to 360. */
  h: number
}

export function labToLch({ L, a, b }: Lab): Lch {
  const h = (Math.atan2(b, a) * 180) / Math.PI
  return { L, C: Math.hypot(a, b), h: h < 0 ? h + 360 : h }
}

export function lchToLab({ L, C, h }: Lch): Lab {
  const r = (h * Math.PI) / 180
  return { L, a: C * Math.cos(r), b: C * Math.sin(r) }
}

/** Turns a colour round the wheel by `degrees`, keeping lightness and chroma. */
export function rotateHue(lab: Lab, degrees: number): Lab {
  const lch = labToLch(lab)
  // the hue only feeds cos and sin, so a result 360 degrees lower gives the same Lab.
  return lchToLab({ ...lch, h: (((lch.h + degrees) % 360) + 360) % 360 })
}

export const HARMONIES = [
  {
    id: 'complementary',
    name: 'Complementary',
    description: 'The opposite side of the wheel. Strong contrast.',
    offsets: [180],
  },
  {
    id: 'split-complementary',
    name: 'Split complementary',
    description: 'Either side of the opposite. Contrast with less tension.',
    offsets: [150, 210],
  },
  {
    id: 'analogous',
    name: 'Analogous',
    description: 'Neighbours on the wheel. Calm and natural.',
    offsets: [-30, 30],
  },
  {
    id: 'triadic',
    name: 'Triadic',
    description: 'Three colours evenly spaced. Bold but balanced.',
    offsets: [120, 240],
  },
  {
    id: 'square',
    name: 'Square',
    description: 'Four colours evenly spaced. Rich, so let one lead.',
    offsets: [90, 180, 270],
  },
] as const

export type HarmonyId = (typeof HARMONIES)[number]['id']

/** Below this chroma a colour is close to grey, so its hue means little. */
export const MIN_CHROMA = 8

/** A paint of the base's own brand is used if it is within this difference of the ideal colour. */
export const SAME_BRAND_WITHIN = 4

export interface HarmonyPick<P extends PaintWithLab> {
  /** The ideal colour for this slot. */
  target: Lab
  paint: P
  /** CIEDE2000 difference between the paint and the ideal colour. */
  distance: number
}

export interface Harmony<P extends PaintWithLab> {
  id: HarmonyId
  name: string
  description: string
  picks: HarmonyPick<P>[]
}

/**
 * The harmonies of a colour, each as real paints.
 * - For a paint, only compatible paints are used (as in matching), the paint itself is left
 *   out, and its own brand is preferred when one is within SAME_BRAND_WITHIN of the ideal.
 * - Returns null for a near-grey, which has no clear hue.
 *
 * Each slot searches a lightness-ordered index rather than the whole catalogue
 * (src/lib/colour/lightness-index.ts), which matters because there are ten slots across the
 * five harmonies.
 */
export function findHarmonies<P extends PaintWithLab>(
  base: { lab: Lab; paint?: Paint },
  paints: readonly P[],
): Harmony<P>[] | null {
  if (labToLch(base.lab).C < MIN_CHROMA) return null
  const index = lightnessIndex(paints)
  const basePaint = base.paint
  const allowed = basePaint ? (p: P) => p.id !== basePaint.id && compatible(basePaint, p) : () => true
  const ownBrand = basePaint ? (p: P) => p.brand === basePaint.brand && allowed(p) : null

  return HARMONIES.map((h) => ({
    id: h.id,
    name: h.name,
    description: h.description,
    picks: h.offsets.flatMap((offset) => {
      const target = rotateHue(base.lab, offset)
      const own = ownBrand ? nearestInIndex(target, index, ownBrand) : null
      const pick = own && own.distance <= SAME_BRAND_WITHIN ? own : nearestInIndex(target, index, allowed)
      return pick ? [{ target, ...pick }] : []
    }),
  }))
}
