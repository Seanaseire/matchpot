import { describe, expect, it } from 'vitest'

import { deltaE2000 } from '@/lib/colour/ciede2000'
import { labToLch, lchToLab } from '@/lib/colour/harmony'
import { withLab, type Paint, type PaintWithLab } from '@/lib/colour/match'
import { DEFAULT_PALETTE_SIZE as PALETTE_SIZE, generatePalette, roleFor, type PaletteInput } from '@/lib/colour/palette'

const paint = (id: string, brand: string, lch: { L: number; C: number; h: number }, extra: Partial<Paint> = {}): PaintWithLab => ({
  ...withLab({ id, brand, range: null, name: id, code: null, hex: '#000000', finish: 'matt', type: 'paint', ...extra }),
  lab: lchToLab(lch),
})

// Two brands, each with paints every 10 degrees at three lightness levels.
const paints: PaintWithLab[] = []
for (const brand of ['a', 'b']) {
  for (let h = 0; h < 360; h += 10) {
    for (const L of [35, 55, 75]) paints.push(paint(`${brand}-${h}-${L}`, brand, { L, C: 40, h }))
  }
}
const wash = paint('a-wash', 'a', { L: 55, C: 40, h: 0 }, { type: 'wash' })
const metal = paint('a-metal', 'a', { L: 55, C: 40, h: 0 }, { finish: 'metallic' })
const all = [...paints, wash, metal]

const input = (over: Partial<PaletteInput<PaintWithLab>> = {}): PaletteInput<PaintWithLab> => ({
  paints: all,
  harmony: 'triadic',
  brands: [],
  seed: 1,
  locked: new Map(),
  ...over,
})

const ids = (p: ReturnType<typeof generatePalette>) => p.slots.map((s) => s.paint.id)

describe('generatePalette', () => {
  it('fills every slot with different paints', () => {
    const p = generatePalette(input())
    expect(p.slots).toHaveLength(PALETTE_SIZE)
    expect(new Set(ids(p)).size).toBe(PALETTE_SIZE)
  })

  it('is the same for the same seed and changes with another', () => {
    expect(ids(generatePalette(input({ seed: 5 })))).toEqual(ids(generatePalette(input({ seed: 5 }))))
    expect(ids(generatePalette(input({ seed: 5 })))).not.toEqual(ids(generatePalette(input({ seed: 6 }))))
  })

  it('starts from the given paint and follows the harmony around it', () => {
    const from = paints.find((p) => p.id === 'a-0-55')!
    const p = generatePalette(input({ from }))
    expect(p.slots[0]!.paint.id).toBe('a-0-55')
    expect(p.slots[0]!.locked).toBe(true)
    // Triadic: slots 1 and 2 sit about 120 and 240 degrees round from the start.
    const hue = (i: number) => labToLch(p.slots[i]!.paint.lab).h
    expect(Math.abs(hue(1) - 120)).toBeLessThanOrEqual(20)
    expect(Math.abs(hue(2) - 240)).toBeLessThanOrEqual(20)
  })

  it('keeps locked slots when generating again, and builds the rest around them', () => {
    const lockedPaint = paints.find((p) => p.id === 'b-200-55')!
    const locked = new Map([[2, lockedPaint]])
    for (const seed of [1, 2, 3]) {
      const p = generatePalette(input({ locked, seed, harmony: 'complementary' }))
      expect(p.slots[2]!.paint.id).toBe('b-200-55')
      expect(p.slots[2]!.locked).toBe(true)
      expect(ids(p).filter((id) => id === 'b-200-55')).toHaveLength(1)
      // Complementary roles: slot 2 is the anchor lightened, so slot 0 has the same hue.
      expect(Math.abs(labToLch(p.slots[0]!.paint.lab).h - 200)).toBeLessThanOrEqual(20)
    }
  })

  it('only uses the chosen brands, apart from the starting paint', () => {
    const from = paints.find((p) => p.id === 'a-90-55')!
    const p = generatePalette(input({ from, brands: ['b'] }))
    expect(p.slots.slice(1).every((s) => s.paint.brand === 'b')).toBe(true)
  })

  it('prefers the starting paint brand when it is close enough', () => {
    const from = paints.find((p) => p.id === 'a-90-55')!
    const p = generatePalette(input({ from }))
    expect(p.slots.every((s) => s.paint.brand === 'a')).toBe(true)
  })

  it('leaves out washes, and metallics unless starting from one', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(ids(generatePalette(input({ seed })))).not.toContain('a-wash')
      expect(ids(generatePalette(input({ seed })))).not.toContain('a-metal')
    }
  })

  it('uses the nearest paint for a hex start', () => {
    const hex = lchToLab({ L: 55, C: 40, h: 120 })
    const p = generatePalette(input({ hex }))
    expect(deltaE2000(p.slots[0]!.paint.lab, hex)).toBeLessThan(1)
  })

  it('picks a harmony for "any"', () => {
    const p = generatePalette(input({ harmony: 'any', seed: 9 }))
    expect(['complementary', 'split-complementary', 'analogous', 'triadic', 'square']).toContain(p.harmony)
  })

  it('still makes a palette from a grey', () => {
    const grey = paint('grey', 'a', { L: 50, C: 2, h: 0 })
    const p = generatePalette(input({ from: grey, paints: [...all, grey] }))
    expect(p.slots).toHaveLength(PALETTE_SIZE)
  })

  it('makes palettes of 2 to 10 colours, all different', () => {
    for (const size of [2, 3, 7, 10]) {
      const p = generatePalette(input({ size, seed: size }))
      expect(p.slots).toHaveLength(size)
      expect(new Set(ids(p)).size).toBe(size)
    }
  })

  it('keeps sizes within 2 to 10', () => {
    expect(generatePalette(input({ size: 1 })).slots).toHaveLength(2)
    expect(generatePalette(input({ size: 40 })).slots).toHaveLength(10)
  })

  it('adds a colour without changing the others when they are all locked', () => {
    const first = generatePalette(input({ seed: 3 }))
    const locked = new Map(first.slots.map((s, i) => [i, s.paint]))
    const grown = generatePalette(input({ seed: 99, locked, size: 6, harmony: first.harmony ?? 'random' }))
    expect(ids(grown).slice(0, 5)).toEqual(ids(first))
    expect(grown.slots).toHaveLength(6)
    expect(ids(first)).not.toContain(grown.slots[5]!.paint.id)
  })
})

describe('roleFor', () => {
  it('goes through the hues, then round again lighter, then darker', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((i) => roleFor('triadic', i))).toEqual([
      [0, 0],
      [120, 0],
      [240, 0],
      [0, 25],
      [120, 25],
      [240, 25],
      [0, -20],
    ])
    expect(roleFor('complementary', 2)).toEqual([0, 25])
  })
})
describe('random colours', () => {
  const rnd = (over: Partial<PaletteInput<PaintWithLab>> = {}) => generatePalette(input({ harmony: 'random', ...over }))

  it('fills every slot with distinct opaque, non-metallic paints and no harmony', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const p = rnd({ seed })
      expect(p.harmony).toBeNull()
      expect(p.slots).toHaveLength(PALETTE_SIZE)
      expect(new Set(ids(p)).size).toBe(PALETTE_SIZE)
      expect(ids(p)).not.toContain('a-wash')
      expect(ids(p)).not.toContain('a-metal')
    }
  })

  it('keeps colours apart', () => {
    const p = rnd({ seed: 7 })
    for (const a of p.slots) for (const b of p.slots) if (a !== b) expect(deltaE2000(a.paint.lab, b.paint.lab)).toBeGreaterThan(10)
  })

  it('is the same for the same seed and changes with it', () => {
    expect(ids(rnd({ seed: 11 }))).toEqual(ids(rnd({ seed: 11 })))
    expect(ids(rnd({ seed: 11 }))).not.toEqual(ids(rnd({ seed: 12 })))
  })

  it('keeps locked and starting paints, and the chosen brands', () => {
    const start = paints[5]!
    const locked = new Map([[2, paints[40]!]])
    const p = rnd({ seed: 3, from: start, locked, brands: ['b'] })
    expect(p.slots[0]!.paint).toBe(start)
    expect(p.slots[0]!.locked).toBe(true)
    expect(p.slots[2]!.paint).toBe(paints[40])
    for (const [i, s] of p.slots.entries()) if (i !== 0 && i !== 2) expect(s.paint.brand).toBe('b')
  })

  it('starts a hex with its nearest paint', () => {
    const target = paints[30]!.lab
    expect(rnd({ seed: 4, hex: target }).slots[0]!.paint).toBe(paints[30])
  })
})
describe('excluded brands', () => {
  it('never draws from an excluded brand, in harmonies and random', () => {
    for (const harmony of ['triadic', 'random'] as const) {
      for (const seed of [1, 2, 3]) {
        const p = generatePalette(input({ harmony, seed, excludeBrands: ['a'] }))
        expect(p.slots.every((s) => s.paint.brand === 'b')).toBe(true)
      }
    }
  })

  it('keeps a locked paint from an excluded brand', () => {
    const p = generatePalette(input({ seed: 4, excludeBrands: ['a'], locked: new Map([[0, paints[0]!]]) }))
    expect(p.slots[0]!.paint).toBe(paints[0])
    expect(p.slots.slice(1).every((s) => s.paint.brand === 'b')).toBe(true)
  })
})