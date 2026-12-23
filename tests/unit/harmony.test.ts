import { describe, expect, it } from 'vitest'

import { deltaE2000 } from '@/lib/colour/ciede2000'
import { hexToLab } from '@/lib/colour/convert'
import { findHarmonies, HARMONIES, labToLch, lchToLab, rotateHue, SAME_BRAND_WITHIN } from '@/lib/colour/harmony'
import { withLab, type Paint } from '@/lib/colour/match'

const paint = (id: string, brand: string, lab: { L: number; a: number; b: number }, extra: Partial<Paint> = {}) => ({
  ...withLab({ id, brand, range: null, name: id, code: null, hex: '#000000', finish: null, type: 'paint', ...extra }),
  lab,
})

describe('LCh', () => {
  it('round-trips through Lab', () => {
    const lab = hexToLab('#9A1115')
    const back = lchToLab(labToLch(lab))
    expect(back.L).toBeCloseTo(lab.L, 10)
    expect(back.a).toBeCloseTo(lab.a, 10)
    expect(back.b).toBeCloseTo(lab.b, 10)
  })

  it('keeps lightness and chroma when rotating', () => {
    const lab = hexToLab('#2E7D32')
    const turned = labToLch(rotateHue(lab, 120))
    const start = labToLch(lab)
    expect(turned.L).toBeCloseTo(start.L, 10)
    expect(turned.C).toBeCloseTo(start.C, 10)
    expect(turned.h).toBeCloseTo((start.h + 120) % 360, 10)
  })

  it('wraps hue below 0 and above 360', () => {
    const lab = lchToLab({ L: 50, C: 40, h: 10 })
    expect(labToLch(rotateHue(lab, -30)).h).toBeCloseTo(340, 10)
    expect(labToLch(rotateHue(lab, 360)).h).toBeCloseTo(10, 10)
  })
})

describe('findHarmonies', () => {
  // A ring of 36 paints every 10 degrees, from two brands with slightly different colours.
  const ring = (brand: string, hueShift: number, chroma: number) =>
    Array.from({ length: 36 }, (_, i) => paint(`${brand}-${i * 10}`, brand, lchToLab({ L: 50, C: chroma, h: i * 10 + hueShift })))
  const a = ring('a', 0, 40)
  const b = ring('b', 0, 40.5) // nearly the same colours as brand a
  const base = paint('base', 'a', lchToLab({ L: 50, C: 40, h: 0 }))

  it('returns every harmony with the right number of colours', () => {
    const result = findHarmonies({ lab: base.lab, paint: base }, [...a, ...b])!
    expect(result.map((h) => h.id)).toEqual(HARMONIES.map((h) => h.id))
    expect(result.find((h) => h.id === 'complementary')!.picks).toHaveLength(1)
    expect(result.find((h) => h.id === 'triadic')!.picks).toHaveLength(2)
    expect(result.find((h) => h.id === 'square')!.picks).toHaveLength(3)
  })

  it('picks paints near the ideal hue', () => {
    const result = findHarmonies({ lab: base.lab, paint: base }, a)!
    const comp = result.find((h) => h.id === 'complementary')!.picks[0]!
    expect(comp.paint.id).toBe('a-180')
  })

  it('prefers the base paint brand when it is close enough', () => {
    const result = findHarmonies({ lab: base.lab, paint: base }, [...a, ...b])!
    for (const h of result) for (const p of h.picks) expect(p.paint.brand).toBe('a')
  })

  it('uses another brand when its own brand is too far from the ideal', () => {
    // Brand a only has paints at 0 degrees. Brand b has the full ring.
    const onlyRed = [paint('a-red', 'a', lchToLab({ L: 50, C: 40, h: 5 }))]
    const result = findHarmonies({ lab: base.lab, paint: base }, [...onlyRed, ...b])!
    const comp = result.find((h) => h.id === 'complementary')!.picks[0]!
    expect(comp.paint.brand).toBe('b')
    expect(deltaE2000(comp.target, onlyRed[0]!.lab)).toBeGreaterThan(SAME_BRAND_WITHIN)
  })

  it('never offers the paint itself or an incompatible type', () => {
    const wash = paint('wash-180', 'a', lchToLab({ L: 50, C: 40, h: 180 }), { type: 'wash' })
    const result = findHarmonies({ lab: base.lab, paint: base }, [base, wash, ...b])!
    const ids = result.flatMap((h) => h.picks.map((p) => p.paint.id))
    expect(ids).not.toContain('base')
    expect(ids).not.toContain('wash-180')
  })

  it('works for a bare colour with no paint', () => {
    const result = findHarmonies({ lab: base.lab }, [...a, ...b])!
    expect(result.every((h) => h.picks.length > 0)).toBe(true)
  })

  it('returns null for a near-grey', () => {
    expect(findHarmonies({ lab: hexToLab('#808080') }, a)).toBeNull()
  })
})
