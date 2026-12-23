import { describe, expect, it } from 'vitest'

import { deltaE2000 } from '@/lib/colour/ciede2000'
import { legibleOpacity, luminance } from '@/lib/colour/contrast'
import { hexToLab, hexToRgb, isHex } from '@/lib/colour/convert'
import { findHarmonies, labToLch, lchToLab, MIN_CHROMA, rotateHue } from '@/lib/colour/harmony'
import { compatible, findFallbacks, findMatches, TRANSPARENT_TYPES, withLab, type Paint } from '@/lib/colour/match'
import { roleFor } from '@/lib/colour/palette'

const paint = (id: string, brand: string, hex: string, extra: Partial<Paint> = {}) =>
  withLab({ id, brand, range: null, name: id, code: null, hex, finish: null, type: null, ...extra })

describe('contrast', () => {
  it('has no luminance for black, and full for white', () => {
    expect(luminance('#000000')).toBe(0)
    expect(luminance('#FFFFFF')).toBeCloseTo(1, 10)
  })

  it('caps the opacity at 1', () => {
    expect(legibleOpacity('#FFFFFF', 1.5)).toBe(1)
    expect(legibleOpacity('#000000', 1)).toBe(1)
  })
})

describe('hex checks', () => {
  it('ignores spaces round a hex colour', () => {
    expect(isHex('  #FFF ')).toBe(true)
    expect(isHex('#FFF ')).toBe(true)
    expect(isHex(' fff')).toBe(true)
  })

  it('names the text that is not a hex colour', () => {
    expect(() => hexToRgb('nope')).toThrow('Not a hex colour: nope')
  })
})

describe('CIEDE2000 hue handling', () => {
  // Chroma this large makes the a* scaling factor exactly 1, so the hues are exactly 135 and
  // 315 degrees (180 apart) or 45 and 315 degrees (their sum is 360).
  const K = 10000
  const at = (a: number, b: number) => ({ L: 50, a, b })

  it('takes exactly opposite hues in either order', () => {
    expect(deltaE2000(at(-K, K), at(1.2 * K, -1.2 * K))).toBeCloseTo(88.06756738501964, 8)
    expect(deltaE2000(at(1.2 * K, -1.2 * K), at(-K, K))).toBeCloseTo(88.06756738501964, 8)
  })

  it('takes hues that add up to exactly 360', () => {
    expect(deltaE2000(at(K, K), at(1.2 * K, -1.2 * K))).toBeCloseTo(71.00169513620739, 8)
    expect(deltaE2000(at(1.2 * K, -1.2 * K), at(K, K))).toBeCloseTo(71.00169513620739, 8)
  })

  it('wraps a hue gap of more than 180 degrees back to the short way round', () => {
    expect(deltaE2000({ L: 80.96346836537123, a: -11.054799808189273, b: -42.322569508105516 }, { L: 61.09806450549513, a: 35.31336788088083, b: 52.00007990933955 })).toBeCloseTo(51.87943677541162, 8)
    expect(deltaE2000({ L: 61.09806450549513, a: 35.31336788088083, b: 52.00007990933955 }, { L: 80.96346836537123, a: -11.054799808189273, b: -42.322569508105516 })).toBeCloseTo(51.87943677541162, 8)
  })

  it('averages hues that sit either side of 0 degrees', () => {
    expect(deltaE2000({ L: 42.14393459260464, a: 7.601463021710515, b: 53.564369436353445 }, { L: 33.6368357995525, a: 33.25925689190626, b: -27.093842988833785 })).toBeCloseTo(50.65194443164988, 8)
    expect(deltaE2000({ L: 2.460844675078988, a: 13.307499764487147, b: 14.373639710247517 }, { L: 9.139047074131668, a: 55.125439558178186, b: -59.39126671291888 })).toBeCloseTo(35.03175062289644, 8)
  })

})

describe('LCh', () => {
  it('gives a hue of 0, not 360, on the positive a axis', () => {
    expect(labToLch({ L: 50, a: 10, b: 0 }).h).toBe(0)
  })

  it('rotates a hue by turning the colour round the wheel', () => {
    const turned = rotateHue({ L: 50, a: 10, b: 0 }, 90)
    expect(turned.a).toBeCloseTo(0, 10)
    expect(turned.b).toBeCloseTo(10, 10)
  })
})

describe('compatible finishes', () => {
  const finish = (value: string | null) => paint('p', 'a', '#000000', { finish: value })

  it('lets an unknown finish stand in for anything, either way round', () => {
    expect(compatible(finish(null), finish('metallic'))).toBe(true)
    expect(compatible(finish('metallic'), finish(null))).toBe(true)
    expect(compatible(finish(null), finish('matt'))).toBe(true)
    expect(compatible(finish('matt'), finish(null))).toBe(true)
  })

  it('keeps metallics with metallics, and others with others', () => {
    expect(compatible(finish('metallic'), finish('metallic'))).toBe(true)
    expect(compatible(finish('matt'), finish('metallic'))).toBe(false)
    expect(compatible(finish('metallic'), finish('gloss'))).toBe(false)
    expect(compatible(finish('matt'), finish('gloss'))).toBe(true)
  })
})

describe('findMatches, ordering and limits', () => {
  const target = paint('t', 'a', '#A32F26')
  // Lighter and lighter reds, so each is further from the target than the one before.
  const reds = ['#A32F26', '#A53128', '#A8352B', '#AB392F'].map((hex, i) => paint(`r${i}`, 'b', hex))
  const loose = { exactMax: 50, closeMax: 50 }

  it('does not list the target paint itself, even when its own brand is allowed', () => {
    const result = findMatches({ lab: target.lab, paint: target }, [target, ...reds], { otherBrandsOnly: false })
    expect([...result.exact, ...result.close].map((m) => m.paint.id)).not.toContain('t')
  })

  it('sorts exact matches closest first, whatever order they arrive in', () => {
    for (const pool of [reds, [...reds].reverse()]) {
      const { exact } = findMatches({ lab: target.lab, paint: target }, pool, { thresholds: loose })
      expect(exact.map((m) => m.paint.id)).toEqual(['r0', 'r1', 'r2', 'r3'])
    }
  })

  it('sorts close matches closest first, whatever order they arrive in', () => {
    for (const pool of [reds, [...reds].reverse()]) {
      const { close } = findMatches({ lab: target.lab, paint: target }, pool, { thresholds: { exactMax: -1, closeMax: 50 } })
      expect(close.map((m) => m.paint.id)).toEqual(['r0', 'r1', 'r2', 'r3'])
    }
  })

  it('puts equally close paints in id order', () => {
    const twins = ['z', 'y', 'x'].map((id) => paint(id, 'b', '#A63228'))
    const { exact } = findMatches({ lab: target.lab, paint: target }, twins, { thresholds: loose })
    expect(exact.map((m) => m.paint.id)).toEqual(['x', 'y', 'z'])
    const { close } = findMatches({ lab: target.lab, paint: target }, twins, { thresholds: { exactMax: -1, closeMax: 50 } })
    expect(close.map((m) => m.paint.id)).toEqual(['x', 'y', 'z'])
  })

  it('counts a difference of exactly exactMax as exact and exactly closeMax as close', () => {
    const near = reds[2]!
    const d = deltaE2000(target.lab, near.lab)
    const atExact = findMatches({ lab: target.lab, paint: target }, [near], { thresholds: { exactMax: d, closeMax: d } })
    expect(atExact.exact.map((m) => m.paint.id)).toEqual(['r2'])
    expect(atExact.close).toEqual([])
    const atClose = findMatches({ lab: target.lab, paint: target }, [near], { thresholds: { exactMax: 0, closeMax: d } })
    expect(atClose.exact).toEqual([])
    expect(atClose.close.map((m) => m.paint.id)).toEqual(['r2'])
  })

  it('returns every close match without a limit, and the first few with one', () => {
    const thresholds = { exactMax: -1, closeMax: 50 }
    expect(findMatches({ lab: target.lab, paint: target }, reds, { thresholds }).close).toHaveLength(4)
    expect(findMatches({ lab: target.lab, paint: target }, reds, { thresholds, closeLimit: 2 }).close.map((m) => m.paint.id)).toEqual(['r0', 'r1'])
    expect(findMatches({ lab: target.lab, paint: target }, reds, { thresholds, closeLimit: 0 }).close).toEqual([])
  })
})

describe('findFallbacks, ordering and limits', () => {
  const base = paint('base', 'a', '#A32F26', { type: 'paint' })
  const reds = (type: string) => ['#A32F26', '#A53128', '#A8352B', '#AB392F'].map((hex, i) => paint(`${type}${i}`, 'b', hex, { type }))

  it('lists the nearest paints closest first, whatever order they arrive in', () => {
    for (const pool of [reds('paint'), [...reds('paint')].reverse()]) {
      expect(findFallbacks(base, pool).nearest.map((m) => m.paint.id)).toEqual(['paint0', 'paint1', 'paint2', 'paint3'])
    }
  })

  it('lists other types closest first, whatever order they arrive in', () => {
    for (const pool of [reds('wash'), [...reds('wash')].reverse()]) {
      expect(findFallbacks(base, pool).otherType.map((m) => m.paint.id)).toEqual(['wash0', 'wash1', 'wash2', 'wash3'])
    }
  })

  it('keeps another type that is exactly at the close limit', () => {
    const wash = reds('wash')[2]!
    const d = deltaE2000(base.lab, wash.lab)
    expect(findFallbacks(base, [wash], { closeMax: d }).otherType.map((m) => m.paint.id)).toEqual(['wash2'])
    expect(findFallbacks(base, [wash], { closeMax: d - 1e-9 }).otherType).toEqual([])
  })

  it('cuts both lists to the limit', () => {
    const pool = [...reds('paint'), ...reds('wash')]
    const result = findFallbacks(base, pool, { limit: 2 })
    expect(result.nearest.map((m) => m.paint.id)).toEqual(['paint0', 'paint1'])
    expect(result.otherType.map((m) => m.paint.id)).toEqual(['wash0', 'wash1'])
  })
})

describe('findHarmonies, edge cases', () => {
  const baseLab = lchToLab({ L: 50, C: 40, h: 0 })
  const base = paint('base', 'a', '#000000', { type: 'paint' })
  const pick = (result: ReturnType<typeof findHarmonies>, id: string) => result!.find((h) => h.id === id)!.picks[0]!
  const lch = (id: string, brand: string, C: number, h: number) => ({ ...paint(id, brand, '#000000', { type: 'paint' }), lab: lchToLab({ L: 50, C, h }) })

  it('takes the first of two equally close paints', () => {
    const first = lch('first', 'b', 40, 180)
    const second = lch('second', 'b', 40, 180)
    expect(pick(findHarmonies({ lab: baseLab }, [first, second]), 'complementary').paint.id).toBe('first')
    expect(pick(findHarmonies({ lab: baseLab }, [second, first]), 'complementary').paint.id).toBe('second')
  })

  it('treats a chroma of exactly the minimum as having a hue', () => {
    const lab = { L: 50, a: MIN_CHROMA, b: 0 }
    expect(findHarmonies({ lab }, [lch('p', 'b', 40, 180)])).not.toBeNull()
    expect(findHarmonies({ lab: { L: 50, a: MIN_CHROMA - 0.01, b: 0 } }, [lch('p', 'b', 40, 180)])).toBeNull()
  })

  it('prefers a paint of its own brand to a nearer one of another brand when it is close enough', () => {
    const own = lch('own', 'a', 40, 185)
    const other = lch('other', 'b', 40, 180)
    const result = findHarmonies({ lab: baseLab, paint: base }, [own, other])
    const comp = pick(result, 'complementary')
    expect(comp.paint.id).toBe('own')
    expect(comp.distance).toBeLessThan(4)
    expect(deltaE2000(comp.target, other.lab)).toBeLessThan(comp.distance)
  })

  it('takes the nearest paint of any brand when its own brand has no paint at all', () => {
    const result = findHarmonies({ lab: baseLab, paint: base }, [lch('far', 'b', 40, 190), lch('near', 'c', 40, 180)])
    expect(pick(result, 'complementary').paint.id).toBe('near')
  })

  it('takes only paints that can stand in for the paint', () => {
    const wash = { ...lch('wash', 'a', 40, 180), type: 'wash' }
    const result = findHarmonies({ lab: baseLab, paint: base }, [wash, lch('plain', 'b', 40, 200)])
    expect(pick(result, 'complementary').paint.id).toBe('plain')
  })
})

describe('dark colours in Lab', () => {
  it('converts the darkest colours with the linear part of the curves', () => {
    const near = hexToLab('#050505')
    expect(near.L).toBeCloseTo(1.3708741, 6)
    const navy = hexToLab('#0A1428')
    expect(navy.L).toBeCloseTo(6.4854729, 6)
    expect(navy.a).toBeCloseTo(3.1044394, 6)
    expect(navy.b).toBeCloseTo(-14.9155996, 6)
  })
})

describe('transparent types', () => {
  it('are washes, contrast paints, glazes and inks', () => {
    expect([...TRANSPARENT_TYPES].sort()).toEqual(['contrast', 'glaze', 'ink', 'wash'])
  })
})

describe('palette lightness steps', () => {
  it('runs through every step, then starts again', () => {
    // Complementary has two hues, so slot 2k is the start of round k.
    const lifts = Array.from({ length: 12 }, (_, k) => roleFor('complementary', 2 * k)[1])
    expect(lifts).toEqual([0, 25, -20, 15, -30, 35, -10, 30, -25, 10, 0, 25])
    expect(roleFor('triadic', 3 * 8 + 2)).toEqual([240, -25])
  })
})