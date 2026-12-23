// Palette generator: a palette of real paints built from a colour harmony. Pure.
//
// A palette has 2 to 10 slots. Each harmony gives every slot a role: a turn round the LCh wheel
// from the anchor colour, and a change in lightness (see roleFor). Each slot's ideal colour is
// nudged a little at random (from the seed), then filled with one of the few nearest paints,
// so "generate again" gives a new palette in the same harmony.
//
// Locked slots keep their paint. When something is locked (or the palette starts from a
// paint), that paint is the anchor, and the other slots are worked out around it, so they
// still fit the harmony.

import { deltaE2000 } from './ciede2000'
import type { Lab } from './convert'
import { keepNearest } from './keep-nearest'
import type { PaintWithLab } from './match'
import { labToLch, lchToLab, MIN_CHROMA, SAME_BRAND_WITHIN, type HarmonyId } from './harmony'
import { seededRandom } from '../gradient'

export const MIN_PALETTE_SIZE = 2
export const MAX_PALETTE_SIZE = 10
export const DEFAULT_PALETTE_SIZE = 5

/** The hues of each harmony, as turns in degrees from the anchor. */
export const HARMONY_HUES: Record<HarmonyId, readonly number[]> = {
  complementary: [0, 180],
  'split-complementary': [0, 150, 210],
  analogous: [0, -30, 30],
  triadic: [0, 120, 240],
  square: [0, 90, 180, 270],
}

export const HARMONY_IDS = Object.keys(HARMONY_HUES) as HarmonyId[]

/** Lightness changes, one for each time round the harmony's hues: same, lighter, darker, ... */
const LIFTS = [0, 25, -20, 15, -30, 35, -10, 30, -25, 10]

/**
 * The role of slot `i`: [hue turn in degrees, lightness change in L units]. Slots go through
 * the harmony's hues in order, then round again a little lighter, then darker, and so on.
 * Triadic with 5 slots: base, +120, +240, base lighter, +120 lighter.
 */
export function roleFor(harmony: HarmonyId, i: number): readonly [number, number] {
  const hues = HARMONY_HUES[harmony]
  return [hues[i % hues.length]!, LIFTS[Math.floor(i / hues.length) % LIFTS.length]!]
}

export const clampPaletteSize = (n: number) =>
  Math.min(MAX_PALETTE_SIZE, Math.max(MIN_PALETTE_SIZE, Math.round(n)))

/** How many of the nearest paints a slot picks from at random. */
const PICK_FROM = 3

export interface PaletteInput<P extends PaintWithLab> {
  paints: readonly P[]
  /** A harmony, "any" to pick one from the seed, or "random" for random colours with no harmony. */
  harmony: HarmonyId | 'any' | 'random'
  /** Brand ids to draw from. Empty means all brands. Locked and starting paints are kept anyway. */
  brands: readonly string[]
  /** Brand ids never to draw from. Locked and starting paints are kept anyway. */
  excludeBrands?: readonly string[]
  seed: number
  /** Start from this paint (it fills slot 0). */
  from?: P
  /** Start from this colour (slot 0 gets the nearest paint). Ignored when `from` is set. */
  hex?: Lab
  /** Slot index to paint, for slots the user has locked. */
  locked: ReadonlyMap<number, P>
  /** Number of colours, 2 to 10. Defaults to DEFAULT_PALETTE_SIZE. */
  size?: number
}

export interface PaletteSlot<P> {
  paint: P
  locked: boolean
  /** The ideal colour for this slot before it was filled. */
  target: Lab
}

export interface Palette<P> {
  /** The harmony used. Null for random colours. */
  harmony: HarmonyId | null
  slots: PaletteSlot<P>[]
}

function clampLch(L: number, C: number, h: number) {
  // the hue only feeds cos and sin in lchToLab, so a value 360 degrees lower gives the same Lab.
  return { L: Math.min(95, Math.max(8, L)), C: Math.max(0, C), h: ((h % 360) + 360) % 360 }
}

export function generatePalette<P extends PaintWithLab>(input: PaletteInput<P>): Palette<P> {
  if (input.harmony === 'random') return randomPalette(input)
  const random = seededRandom(input.seed)
  const harmony = input.harmony === 'any' ? HARMONY_IDS[Math.floor(random() * HARMONY_IDS.length)]! : input.harmony
  const size = clampPaletteSize(input.size ?? DEFAULT_PALETTE_SIZE)
  const role = (i: number) => roleFor(harmony, i)

  // Palettes use opaque paints. A metallic is only used if the palette starts from one.
  const brandSet = new Set(input.brands)
  const excluded = new Set(input.excludeBrands)
  const brandOk = (p: P) => (brandSet.size === 0 || brandSet.has(p.brand)) && !excluded.has(p.brand)
  const opaque = input.paints.filter((p) => p.type === null || p.type === 'paint' || p.type === 'primer')

  // The anchor: the starting paint, else the lowest locked slot, else the hex, else random.
  const firstLocked = [...input.locked.entries()].sort((a, b) => a[0] - b[0])[0]
  let anchorPaint: P | undefined = input.from ?? firstLocked?.[1]
  const anchorSlot = input.from ? 0 : (firstLocked?.[0] ?? 0)
  let anchorLab: Lab
  if (anchorPaint) {
    anchorLab = anchorPaint.lab
  } else if (input.hex) {
    anchorLab = input.hex
  } else {
    // A random start: a reasonably colourful paint of the chosen brands, so the harmony has a clear hue.
    const allowed = opaque.filter(brandOk)
    const colourful = allowed.filter((p) => labToLch(p.lab).C >= 15 && p.finish !== 'metallic')
    const start = colourful[Math.floor(random() * colourful.length)] ?? allowed[0] ?? opaque[0]!
    anchorPaint = start
    anchorLab = start.lab
  }

  const anchorLch = labToLch(anchorLab)
  // A near-grey has no hue to turn, so give the other slots a hue and some colour from the seed.
  const grey = anchorLch.C < MIN_CHROMA
  const baseHue = (grey ? random() * 360 : anchorLch.h) - role(anchorSlot)[0]
  const baseChroma = grey ? 30 : anchorLch.C
  const baseL = anchorLch.L - role(anchorSlot)[1]

  const metallicOk = anchorPaint?.finish === 'metallic'
  const pool = opaque.filter((p) => brandOk(p) && (metallicOk || p.finish !== 'metallic'))
  const preferBrand = anchorPaint?.brand
  const used = new Set<string>([...input.locked.values()].map((p) => p.id))
  if (input.from) used.add(input.from.id)

  const slots: PaletteSlot<P>[] = []
  for (let i = 0; i < size; i++) {
    const [turn, lift] = role(i)
    // Each slot gets its own random numbers, so locking one slot does not reshuffle the others.
    const r = seededRandom(input.seed ^ ((i + 1) * 0x9e3779b9))
    const isAnchor = i === anchorSlot
    const target: Lab = isAnchor
      ? anchorLab
      : lchToLab(
          clampLch(
            baseL + lift + (r() - 0.5) * 10,
            baseChroma * (0.85 + r() * 0.3),
            baseHue + turn + (r() - 0.5) * 12,
          ),
        )

    const locked = input.locked.get(i) ?? (input.from && i === 0 ? input.from : undefined)
    if (locked) {
      slots.push({ paint: locked, locked: true, target })
      continue
    }
    if (isAnchor && anchorPaint) {
      slots.push({ paint: anchorPaint, locked: false, target })
      used.add(anchorPaint.id)
      continue
    }

    // The few nearest, kept without ranking the whole pool. Two lists in one pass: the anchor's
    // own brand close to the ideal, and any brand.
    const ownBrand = keepNearest<P>(PICK_FROM)
    const anyBrand = keepNearest<P>(PICK_FROM)
    for (const p of pool) {
      if (used.has(p.id)) continue
      const d = deltaE2000(target, p.lab)
      anyBrand.offer(p, d)
      if (p.brand === preferBrand && d <= SAME_BRAND_WITHIN) ownBrand.offer(p, d)
    }
    // A colour given as hex fills slot 0 with its nearest paint. Elsewhere, prefer the anchor's
    // brand when its paints are close enough to the ideal, and pick at random among the nearest.
    const own = ownBrand.take()
    const choices = isAnchor ? anyBrand.take().slice(0, 1) : own.length ? own : anyBrand.take()
    const pick = choices[Math.floor(r() * choices.length)]
    if (!pick) break
    used.add(pick.item.id)
    slots.push({ paint: pick.item, locked: false, target })
  }
  return { harmony, slots }
}

/** A random colour this many CIEDE2000 units from every other is clearly a different colour. */
export const RANDOM_SPREAD = 15
/** Random paints tried per slot, keeping the one furthest from the colours already chosen. */
const RANDOM_TRIES = 40

/**
 * Random colours with no harmony. Each open slot gets a random opaque paint from the chosen
 * brands, kept apart from the others so no two look alike. Locked and starting paints stay, and
 * a hex start fills slot 0 with its nearest paint. Metallics only appear if the palette starts
 * from one.
 */
function randomPalette<P extends PaintWithLab>(input: PaletteInput<P>): Palette<P> {
  const size = clampPaletteSize(input.size ?? DEFAULT_PALETTE_SIZE)
  const brandSet = new Set(input.brands)
  const excluded = new Set(input.excludeBrands)
  const metallicOk = input.from?.finish === 'metallic'
  const pool = input.paints.filter(
    (p) =>
      (p.type === null || p.type === 'paint' || p.type === 'primer') &&
      (brandSet.size === 0 || brandSet.has(p.brand)) &&
      !excluded.has(p.brand) &&
      (metallicOk || p.finish !== 'metallic'),
  )

  // Fixed colours first, so the random ones keep away from them.
  const fixed = new Map<number, P>(input.locked)
  if (input.from && !fixed.has(0)) fixed.set(0, input.from)
  if (input.hex && !input.from && !fixed.has(0)) {
    const hex = input.hex
    // Keeps the best distance rather than working the incumbent's out again each step.
    let nearest: { paint: P; distance: number } | undefined
    for (const p of pool) {
      const distance = deltaE2000(hex, p.lab)
      if (!nearest || distance < nearest.distance) nearest = { paint: p, distance }
    }
    if (nearest) fixed.set(0, nearest.paint)
  }
  const chosen: P[] = [...fixed.values()]
  const used = new Set(chosen.map((p) => p.id))

  const slots: PaletteSlot<P>[] = []
  for (let i = 0; i < size; i++) {
    const kept = fixed.get(i)
    if (kept) {
      slots.push({ paint: kept, locked: input.locked.has(i) || input.from === kept, target: kept.lab })
      continue
    }
    // Each slot gets its own random numbers, so locking one slot does not reshuffle the others.
    const r = seededRandom(input.seed ^ ((i + 1) * 0x9e3779b9))
    let best: { p: P; spread: number } | undefined
    for (let t = 0; t < RANDOM_TRIES && pool.length > 0; t++) {
      const p = pool[Math.floor(r() * pool.length)]!
      if (used.has(p.id)) continue
      const spread = Math.min(Infinity, ...chosen.map((c) => deltaE2000(c.lab, p.lab)))
      if (!best || spread > best.spread) best = { p, spread }
      if (spread >= RANDOM_SPREAD) break
    }
    if (!best) break
    used.add(best.p.id)
    chosen.push(best.p)
    slots.push({ paint: best.p, locked: false, target: best.p.lab })
  }
  return { harmony: null, slots }
}