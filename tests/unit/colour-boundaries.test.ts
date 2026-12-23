import { describe, expect, it, vi } from 'vitest'

import { findHarmonies, lchToLab, SAME_BRAND_WITHIN } from '@/lib/colour/harmony'
import type { Paint, PaintWithLab } from '@/lib/colour/match'
import { generatePalette, RANDOM_SPREAD, type PaletteInput } from '@/lib/colour/palette'

// The colour difference is the lightness difference and the random numbers are scripted, so a
// test can land a value exactly on a limit (a difference of exactly 4 or 15) or exactly on the
// last of the random tries, which real colours and a real seed never do.
const script = vi.hoisted(() => ({ draws: [0.5] }))
vi.mock('@/lib/colour/ciede2000', () => ({ deltaE2000: (a: { L: number }, b: { L: number }) => Math.abs(a.L - b.L) }))
vi.mock('@/lib/gradient', () => ({
  seededRandom: () => {
    let k = 0
    return () => script.draws[k++ % script.draws.length]!
  },
}))

const at = (id: string, brand: string, L: number, extra: Partial<Paint> = {}): PaintWithLab => ({
  id,
  brand,
  range: null,
  name: id,
  code: null,
  hex: '#000000',
  finish: 'matt',
  type: 'paint',
  lab: { L, a: 30, b: 10 },
  ...extra,
})

describe('same-brand preference, at its limit', () => {
  it('uses the own-brand paint at exactly the limit, but not beyond it', () => {
    expect(SAME_BRAND_WITHIN).toBe(4)
    const baseLab = lchToLab({ L: 50, C: 40, h: 0 })
    const base = at('base', 'a', 50)
    const other = at('other', 'b', 50)
    const comp = (ownL: number) =>
      findHarmonies({ lab: baseLab, paint: base }, [at('own', 'a', ownL), other])!.find((h) => h.id === 'complementary')!.picks[0]!
    expect(comp(54).paint.id).toBe('own')
    expect(comp(54).distance).toBe(4)
    expect(comp(54.5).paint.id).toBe('other')
  })

  it('does the same when building a palette', () => {
    script.draws = [0.5]
    const from = at('from', 'a', 50)
    const others = [at('b0', 'b', 50), at('b1', 'b', 51), at('b2', 'b', 52)]
    const build = (ownL: number) =>
      generatePalette<PaintWithLab>({
        paints: [from, at('own', 'a', ownL), ...others],
        harmony: 'complementary',
        brands: [],
        seed: 1,
        from,
        locked: new Map(),
        size: 2,
      }).slots.map((s) => s.paint.id)
    // Nothing near enough: one of the three nearest, picked by the middle random number.
    expect(build(54.5)).toEqual(['from', 'b1'])
    expect(build(54)).toEqual(['from', 'own'])
    expect(build(52)).toEqual(['from', 'own'])
  })
})

describe('random colours, at their limits', () => {
  // Pool: the locked paint (L 50) and four others, spread 5, 10, 15 and 30 from it.
  const locked = at('locked', 'a', 50)
  const near = at('near', 'a', 55)
  const mid = at('mid', 'a', 60)
  const edge = at('edge', 'a', 65)
  const far = at('far', 'a', 80)
  const pool = [locked, near, mid, edge, far]
  const draw = (...paints: PaintWithLab[]) => paints.map((p) => (pool.indexOf(p) + 0.5) / pool.length)
  const build = (draws: number[], over: Partial<PaletteInput<PaintWithLab>> = {}) => {
    script.draws = draws
    return generatePalette<PaintWithLab>({
      paints: pool,
      harmony: 'random',
      brands: [],
      seed: 1,
      locked: new Map([[0, locked]]),
      size: 2,
      ...over,
    }).slots.map((s) => s.paint.id)
  }

  it('stops at a spread of exactly the limit', () => {
    expect(RANDOM_SPREAD).toBe(15)
    expect(build(draw(edge, far))).toEqual(['locked', 'edge'])
  })

  it('keeps trying while the spread is under the limit', () => {
    expect(build(draw(near, far))).toEqual(['locked', 'far'])
  })

  it('keeps the furthest of the tries when none reaches the limit', () => {
    // Ends on the nearer one: the final try must not replace a better earlier one.
    expect(build(draw(mid, near))).toEqual(['locked', 'mid'])
    // Starts with the nearer one: a better later try must replace it.
    expect(build(draw(near, mid))).toEqual(['locked', 'mid'])
  })

  it('keeps the first of equally spread tries', () => {
    const twin = at('twin', 'a', 40)
    const twins = [locked, mid, twin]
    script.draws = [1.5 / 3, 2.5 / 3]
    const ids = generatePalette<PaintWithLab>({ paints: twins, harmony: 'random', brands: [], seed: 1, locked: new Map([[0, locked]]), size: 2 }).slots.map((s) => s.paint.id)
    expect(ids).toEqual(['locked', 'mid'])
  })

  it('makes 40 tries and no more', () => {
    const tries = [...draw(near).flatMap((d) => Array<number>(40).fill(d)), ...draw(mid)]
    expect(build(tries)).toEqual(['locked', 'near'])
  })

  it('has nothing to add when the brands have no paints', () => {
    expect(build([0.5], { brands: ['none'] })).toEqual(['locked'])
  })
})
