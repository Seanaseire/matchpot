import { afterEach, describe, expect, it, vi } from 'vitest'

import { attributeLabel, inferAttributes } from '@/lib/attributes'
import { findHarmonies, lchToLab } from '@/lib/colour/harmony'
import { withLab, type Paint, type PaintWithLab } from '@/lib/colour/match'
import { generatePalette } from '@/lib/colour/palette'
import { arrangeGradient, randomSeed } from '@/lib/gradient'
import { CONTACT_EMAIL, LEGAL_UPDATED, MINIMUM_AGE, OPERATOR } from '@/lib/legal'
import { paletteHref, parsePaletteQuery } from '@/lib/palette-url'
import { search, type SearchablePaint } from '@/lib/search'
import { knownBrand } from '@/lib/submissions'
import { createVersionedCache } from '@/lib/versioned-cache'

// Cases the main test files for these modules do not reach: empty inputs, single rows and
// columns, ties, and settings that only apply in production.

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('attributes', () => {
  it('reads Tamiya finishes from the code prefix, and nothing from an unknown prefix', () => {
    const tamiya = (code: string) => inferAttributes({ brand: 'tamiya', range: null, name: 'Red', code }).finish
    expect([tamiya('XF-7'), tamiya('X-7'), tamiya('TS-49'), tamiya('AS-12'), tamiya('LP-1')]).toEqual(['matt', 'gloss', 'gloss', 'matt', null])
  })

  it('labels a value, or says unknown', () => {
    expect(attributeLabel('metallic')).toBe('Metallic')
    expect(attributeLabel(null)).toBe('Unknown')
    expect(attributeLabel('')).toBe('Unknown')
  })
})

describe('legal', () => {
  it('names the operator, a contact, a real date and the minimum age', () => {
    expect(OPERATOR).toBe('Seán Beirne')
    expect(CONTACT_EMAIL).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]+$/)
    expect(Number.isNaN(Date.parse(LEGAL_UPDATED))).toBe(false)
    expect(MINIMUM_AGE).toBe(16)
  })
})

describe('gradient', () => {
  it('makes a whole-number seed below 2^32', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.999999999)
    expect(randomSeed()).toBe(0)
    const top = randomSeed()
    expect(Number.isInteger(top) && top < 2 ** 32 && top > 2 ** 31).toBe(true)
  })

  it('fills a single row or a single column', () => {
    const pool = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, hex: `#${(i * 20).toString(16).padStart(2, '0')}4080` }))
    expect(arrangeGradient(pool, 4, 1, 7)).toHaveLength(4)
    expect(arrangeGradient(pool, 1, 3, 7)).toHaveLength(3)
    expect(new Set(arrangeGradient(pool, 1, 1, 7).map((p) => p.id)).size).toBe(1)
  })
})

describe('palette-url', () => {
  const known = { paint: () => true, brand: () => true }
  it('keeps the harmony a random palette was made with, and puts a start colour in the link', () => {
    expect(parsePaletteQuery({ made: 'triadic' }, known).made).toBe('triadic')
    expect(parsePaletteQuery({ made: 'nonsense' }, known).made).toBeUndefined()
    expect(paletteHref({ hex: '960c09' })).toBe('/palette?hex=960c09')
  })
})

describe('search', () => {
  const p = (id: string, name: string, brandName: string, code: string | null = null): SearchablePaint => ({
    ...withLab({ id, brand: brandName.toLowerCase(), range: null, name, code, hex: '#808080', finish: 'matt', type: 'paint' }),
    brandName,
    brandAliases: [],
    containers: [],
  })

  it('ranks an exact code, an exact name, a name start, a code start, then a name inside', () => {
    const paints = [p('inside', 'Dark Red Brown', 'B'), p('code-start', 'Other', 'B', 'RED-1'), p('start', 'Red Gore', 'B'), p('exact', 'Red', 'B'), p('code', 'Something', 'B', 'red')]
    expect(search(paints, 'red').map((s) => s.kind === 'paint' && s.paint.id)).toEqual(['code', 'exact', 'start', 'code-start', 'inside'])
  })

  it('orders paints of the same name by brand', () => {
    const paints = [p('v', 'Flat Red', 'Vallejo'), p('a', 'Flat Red', 'Army Painter'), p('t', 'Flat Red', 'Tamiya')]
    expect(search(paints, 'flat red').map((s) => s.kind === 'paint' && s.paint.id)).toEqual(['a', 't', 'v'])
  })
})

describe('knownBrand', () => {
  it('works with brands that list no aliases', () => {
    expect(knownBrand([{ id: 'scale75', name: 'Scale75' }], 'Scale 75')?.id).toBe('scale75')
    expect(knownBrand([{ id: 'scale75', name: 'Scale75' }], 'Kimera')).toBeUndefined()
  })
})

describe('versioned cache', () => {
  it('expiring before the first load does nothing', async () => {
    const loadValue = vi.fn(async () => 'v')
    const cache = createVersionedCache({ loadVersion: async () => '1', loadValue, checkEveryMs: 1000 })
    cache.expire()
    expect(await cache.get()).toBe('v')
    expect(loadValue).toHaveBeenCalledTimes(1)
  })
})

const paint = (id: string, brand: string, lch: { L: number; C: number; h: number }, extra: Partial<Paint> = {}): PaintWithLab => ({
  ...withLab({ id, brand, range: null, name: id, code: null, hex: '#000000', finish: 'matt', type: 'paint', ...extra }),
  lab: lchToLab(lch),
})

describe('harmonies with too few paints', () => {
  it('leave out a pick when no paint is compatible', () => {
    const base = paint('base', 'a', { L: 50, C: 40, h: 30 })
    const result = findHarmonies({ lab: base.lab, paint: base }, [base, paint('wash', 'a', { L: 50, C: 40, h: 200 }, { type: 'wash' })])!
    expect(result.every((h) => h.picks.length === 0)).toBe(true)
  })
})

describe('palettes with too few paints', () => {
  const input = { brands: [], seed: 3, locked: new Map<number, PaintWithLab>() }

  it('start from a dull paint when none is colourful', () => {
    const greys = [paint('g1', 'a', { L: 30, C: 2, h: 0 }), paint('g2', 'a', { L: 60, C: 3, h: 90 }), paint('g3', 'a', { L: 80, C: 1, h: 180 })]
    const palette = generatePalette({ ...input, paints: greys, harmony: 'triadic', size: 2 })
    expect(palette.slots.map((s) => s.paint.id)).toContain('g1')
  })

  it('stop a random palette when the paints run out', () => {
    const two = [paint('r1', 'a', { L: 40, C: 40, h: 0 }), paint('r2', 'a', { L: 70, C: 40, h: 180 })]
    const palette = generatePalette({ ...input, paints: two, harmony: 'random', size: 5 })
    expect(palette.slots.map((s) => s.paint.id).sort()).toEqual(['r1', 'r2'])
  })
})

describe('legible text on a paint colour', () => {
  it('blends as opacity does', async () => {
    const { blend } = await import('@/lib/colour/contrast')
    expect(blend('#FFFFFF', '#000000', 0.5)).toBe('#808080')
    expect(blend('#FFFFFF', '#000000', 1)).toBe('#ffffff')
  })

  it('keeps the quiet opacity where it reads, and raises it just enough where it does not', async () => {
    const { blend, contrastRatio, legibleOpacity, MIN_TEXT_CONTRAST, textColourOn } = await import('@/lib/colour/contrast')
    expect(legibleOpacity('#000000', 0.7)).toBe(0.7)
    expect(legibleOpacity('#FFFFFF', 0.8)).toBe(0.8)
    // Mid grey, the hardest case: nearly full ink.
    expect(legibleOpacity('#777777', 0.7)).toBe(0.95)
    expect(legibleOpacity('#777777', 1)).toBe(1)
    const green = '#2B6E3C'
    const a = legibleOpacity(green, 0.7)
    expect(a).toBeGreaterThan(0.7)
    expect(a).toBeLessThan(1)
    const ratio = (alpha: number) => contrastRatio(blend(textColourOn(green), green, alpha), green)
    expect(ratio(a)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST)
    expect(ratio(Math.round((a - 0.05) * 100) / 100)).toBeLessThan(MIN_TEXT_CONTRAST)
  })
})
