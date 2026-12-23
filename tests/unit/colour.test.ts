import { describe, expect, it } from 'vitest'
import { deltaE2000 } from '../../src/lib/colour/ciede2000'
import { hexToLab, hexToRgb, isHex, normaliseHex } from '../../src/lib/colour/convert'
import { findMatches, withLab, type Paint } from '../../src/lib/colour/match'

describe('hex parsing', () => {
  it('accepts 3 and 6 digit hex with or without #', () => {
    expect(normaliseHex('#abc')).toBe('#AABBCC')
    expect(normaliseHex('aabbcc')).toBe('#AABBCC')
    expect(normaliseHex('  #A1B2C3 ')).toBe('#A1B2C3')
  })

  it('rejects things that are not hex colours', () => {
    expect(normaliseHex('#abcd')).toBeNull()
    expect(normaliseHex('Abaddon Black')).toBeNull()
    expect(normaliseHex('#GGGGGG')).toBeNull()
    expect(isHex('X-1')).toBe(false)
    expect(isHex('#FF0000')).toBe(true)
  })

  it('converts to rgb', () => {
    expect(hexToRgb('#FF8000')).toEqual({ r: 255, g: 128, b: 0 })
  })

  it('throws on bad input', () => {
    expect(() => hexToRgb('nope')).toThrow()
  })
})

describe('hex to Lab', () => {
  // Reference values for sRGB under D65.
  it('white and black', () => {
    const white = hexToLab('#FFFFFF')
    expect(white.L).toBeCloseTo(100, 1)
    expect(white.a).toBeCloseTo(0, 1)
    expect(white.b).toBeCloseTo(0, 1)
    const black = hexToLab('#000000')
    expect(black.L).toBeCloseTo(0, 5)
  })

  it('pure red', () => {
    const red = hexToLab('#FF0000')
    expect(red.L).toBeCloseTo(53.24, 1)
    expect(red.a).toBeCloseTo(80.09, 1)
    expect(red.b).toBeCloseTo(67.2, 1)
  })

  it('pure blue', () => {
    const blue = hexToLab('#0000FF')
    expect(blue.L).toBeCloseTo(32.3, 1)
    expect(blue.a).toBeCloseTo(79.19, 1)
    expect(blue.b).toBeCloseTo(-107.86, 1)
  })
})

describe('CIEDE2000', () => {
  // Pairs from the published test data in Sharma, Wu and Dalal (2005).
  const cases: Array<[[number, number, number], [number, number, number], number]> = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
    [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [61, -5, 29], 22.8977],
    [[50, 2.5, 0], [56, -27, -3], 31.903],
    [[50, 2.5, 0], [58, 24, 15], 19.4535],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ]

  it.each(cases)('matches the published value for %j vs %j', (a, b, expected) => {
    const result = deltaE2000({ L: a[0], a: a[1], b: a[2] }, { L: b[0], a: b[1], b: b[2] })
    expect(result).toBeCloseTo(expected, 3)
  })

  it('is zero for identical colours', () => {
    const lab = hexToLab('#336699')
    expect(deltaE2000(lab, lab)).toBe(0)
  })

  it('is symmetric', () => {
    const a = hexToLab('#A32F26')
    const b = hexToLab('#B03A2E')
    expect(deltaE2000(a, b)).toBeCloseTo(deltaE2000(b, a), 10)
  })

  it('ranks a near colour closer than a far one', () => {
    const base = hexToLab('#A32F26')
    expect(deltaE2000(base, hexToLab('#A53028'))).toBeLessThan(deltaE2000(base, hexToLab('#2F26A3')))
  })
})

describe('findMatches', () => {
  const paint = (id: string, brand: string, hex: string, extra: Partial<Paint> = {}) =>
    withLab({ id, brand, range: null, name: id, code: null, hex, finish: null, type: null, ...extra })

  const target = paint('t', 'a', '#A32F26')
  const pool = [
    target,
    paint('same-brand', 'a', '#A32F26'),
    paint('identical', 'b', '#A32F26'),
    paint('near', 'b', '#A63228'),
    paint('close', 'c', '#B04838'),
    paint('far', 'c', '#2F26A3'),
  ]

  it('puts identical colours in exact and near ones in close, nothing far', () => {
    const { exact, close } = findMatches({ lab: target.lab, paint: target }, pool)
    expect(exact.map((m) => m.paint.id)).toContain('identical')
    expect(close.map((m) => m.paint.id)).not.toContain('far')
    expect([...exact, ...close].map((m) => m.paint.id)).not.toContain('t')
  })

  it('leaves out the same brand by default and includes it when asked', () => {
    const def = findMatches({ lab: target.lab, paint: target }, pool)
    expect([...def.exact, ...def.close].map((m) => m.paint.id)).not.toContain('same-brand')
    const all = findMatches({ lab: target.lab, paint: target }, pool, { otherBrandsOnly: false })
    expect(all.exact.map((m) => m.paint.id)).toContain('same-brand')
  })

  it('sorts each list closest first', () => {
    const { close } = findMatches({ lab: target.lab, paint: target }, pool, {
      thresholds: { exactMax: 0, closeMax: 50 },
    })
    const d = close.map((m) => m.distance)
    expect(d).toEqual([...d].sort((x, y) => x - y))
  })

  it('does not cut exact matches when limiting close ones', () => {
    const { exact, close } = findMatches({ lab: target.lab, paint: target }, pool, {
      thresholds: { exactMax: 1, closeMax: 50 },
      closeLimit: 1,
    })
    expect(exact.length).toBeGreaterThan(0)
    expect(close).toHaveLength(1)
  })

  it('keeps matt, satin and gloss together, but not metallic with non-metallic', () => {
    const matt = paint('m', 'a', '#A32F26', { finish: 'matt', type: 'paint' })
    const candidates = [
      paint('gloss', 'b', '#A32F26', { finish: 'gloss', type: 'paint' }),
      paint('satin', 'b', '#A32F26', { finish: 'satin', type: 'paint' }),
      paint('metallic', 'b', '#A32F26', { finish: 'metallic', type: 'paint' }),
      paint('unknown', 'b', '#A32F26'),
    ]
    const ids = findMatches({ lab: matt.lab, paint: matt }, candidates).exact.map((m) => m.paint.id)
    expect(ids.sort()).toEqual(['gloss', 'satin', 'unknown'])
  })

  it('matches paints with primers, and washes only with washes', () => {
    const base = paint('p', 'a', '#A32F26', { type: 'paint' })
    const wash = paint('w', 'a', '#A32F26', { type: 'wash' })
    const candidates = [
      paint('paint', 'b', '#A32F26', { type: 'paint' }),
      paint('primer', 'b', '#A32F26', { type: 'primer' }),
      paint('wash', 'b', '#A32F26', { type: 'wash' }),
      paint('contrast', 'b', '#A32F26', { type: 'contrast' }),
    ]
    const forPaint = findMatches({ lab: base.lab, paint: base }, candidates).exact.map((m) => m.paint.id)
    const forWash = findMatches({ lab: wash.lab, paint: wash }, candidates).exact.map((m) => m.paint.id)
    expect(forPaint.sort()).toEqual(['paint', 'primer'])
    expect(forWash).toEqual(['wash'])
  })

  it('works for a bare colour with no paint', () => {
    const { exact } = findMatches({ lab: hexToLab('#A32F26') }, pool)
    expect(exact.map((m) => m.paint.id)).toEqual(
      expect.arrayContaining(['t', 'same-brand', 'identical']),
    )
  })
})
