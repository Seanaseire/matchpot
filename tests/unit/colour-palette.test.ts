import { describe, expect, it } from 'vitest'

import { lchToLab } from '@/lib/colour/harmony'
import { withLab, type Paint, type PaintWithLab } from '@/lib/colour/match'
import { generatePalette, type Palette, type PaletteInput } from '@/lib/colour/palette'

const make = (id: string, brand: string, lch: { L: number; C: number; h: number }, extra: Partial<Paint> = {}): PaintWithLab => ({
  ...withLab({ id, brand, range: null, name: id, code: null, hex: '#000000', finish: 'matt', type: 'paint', ...extra }),
  lab: lchToLab(lch),
})

// Brand a has chroma 45, brand b 30, brand c 20 at every 20 degrees and four lightness levels,
// so the harmony targets (which keep the anchor's chroma) land between paints.
const catalogue: PaintWithLab[] = []
for (const [brand, C] of [['a', 45], ['b', 30], ['c', 20]] as const) {
  for (let h = 0; h < 360; h += 20) {
    for (const L of [30, 47, 63, 80]) catalogue.push(make(`${brand}${h}-${L}`, brand, { L, C, h: h + (brand === 'b' ? 7 : brand === 'c' ? 13 : 0) }))
  }
}
catalogue.push(make('grey-a', 'a', { L: 50, C: 2, h: 0 }), make('grey-b', 'b', { L: 70, C: 4, h: 0 }))
const byId = (id: string) => catalogue.find((p) => p.id === id)!

const base = (over: Partial<PaletteInput<PaintWithLab>> = {}): PaletteInput<PaintWithLab> => ({
  paints: catalogue,
  harmony: 'triadic',
  brands: [],
  seed: 1,
  locked: new Map(),
  ...over,
})

/** Every slot as "id, locked flag, target L a b". */
const snap = (p: Palette<PaintWithLab>) =>
  p.slots.map((s) => `${s.paint.id}${s.locked ? '*' : ''} ${s.target.L.toFixed(3)} ${s.target.a.toFixed(3)} ${s.target.b.toFixed(3)}`)

const scenarios: Array<[string, () => Palette<PaintWithLab>]> = [
  ['random start, triadic, 7 colours', () => generatePalette(base({ seed: 3, size: 7 }))],
  ['random start, square, 10 colours', () => generatePalette(base({ seed: 8, size: 10, harmony: 'square' }))],
  ['random start, analogous', () => generatePalette(base({ seed: 21, harmony: 'analogous' }))],
  ['from a paint, complementary', () => generatePalette(base({ seed: 4, size: 6, harmony: 'complementary', from: byId('a100-47') }))],
  ['from a paint, split complementary', () => generatePalette(base({ seed: 5, size: 6, harmony: 'split-complementary', from: byId('b220-63') }))],
  ['locked slots 3 and 1, square', () => generatePalette(base({ seed: 6, size: 6, harmony: 'square', locked: new Map([[3, byId('b60-30')], [1, byId('c200-80')]]) }))],
  ['locked slot 4 of 8, triadic', () => generatePalette(base({ seed: 7, size: 8, locked: new Map([[4, byId('a300-47')]]) }))],
  ['from a grey', () => generatePalette(base({ seed: 9, size: 5, harmony: 'analogous', from: byId('grey-a') }))],
  ['from a grey, another seed', () => generatePalette(base({ seed: 10, size: 5, harmony: 'complementary', from: byId('grey-b') }))],
  ['from a paint of chroma 8', () => generatePalette(base({ seed: 11, size: 4, from: { ...make('c8', 'c', { L: 55, C: 8, h: 0 }), lab: { L: 55, a: 8, b: 0 } } }))],
  ['from a paint of chroma 7.9', () => generatePalette(base({ seed: 11, size: 4, from: { ...make('c79', 'c', { L: 55, C: 7.9, h: 0 }), lab: { L: 55, a: 7.99, b: 0 } } }))],
  ['hex start', () => generatePalette(base({ seed: 12, size: 5, hex: lchToLab({ L: 52, C: 38, h: 150 }) }))],
  ['hex start of a grey', () => generatePalette(base({ seed: 13, size: 4, harmony: 'analogous', hex: lchToLab({ L: 52, C: 3, h: 0 }) }))],
  ['brands b only, random start', () => generatePalette(base({ seed: 7, size: 6, brands: ['b'] }))],
  ['brand c left out', () => generatePalette(base({ seed: 14, size: 6, excludeBrands: ['c'], harmony: 'square' }))],
  ['random colours', () => generatePalette(base({ seed: 15, size: 6, harmony: 'random' }))],
  ['random colours from a paint with a lock', () => generatePalette(base({ seed: 16, size: 6, harmony: 'random', from: byId('a40-30'), locked: new Map([[3, byId('b320-80')]]) }))],
  ['random colours from a hex', () => generatePalette(base({ seed: 17, size: 4, harmony: 'random', hex: lchToLab({ L: 40, C: 30, h: 250 }) }))],
]


const EXPECTED: Record<string, string[]> = {
  "random start, triadic, 7 colours": [
    "c40-80 80.000 12.036 15.973",
    "c160-80 81.743 -20.612 2.537",
    "c280-80 83.936 9.407 -18.243",
    "b40-80 95.000 11.792 19.330",
    "c180-80 95.000 -19.909 1.164",
    "b280-80 95.000 8.308 -17.624",
    "c40-63 61.590 11.447 13.962"
  ],
  "random start, square, 10 colours": [
    "a160-47 47.000 -42.286 15.391",
    "a240-47 44.437 -14.338 -37.996",
    "b320-47 42.674 42.737 -15.251",
    "a80-47 42.127 11.319 45.289",
    "a160-63 69.522 -47.094 18.601",
    "b240-80 72.061 -11.021 -38.443",
    "a340-63 67.030 40.397 -16.908",
    "a80-80 76.900 17.182 41.061",
    "a160-30 23.077 -40.557 13.453",
    "a240-30 31.118 -15.949 -45.848"
  ],
  "random start, analogous": [
    "b100-47 47.000 -8.771 28.689",
    "c60-47 43.139 4.586 31.398",
    "a140-47 42.811 -21.915 24.861",
    "b100-80 71.001 -10.898 31.422",
    "b60-80 74.856 7.328 27.701"
  ],
  "from a paint, complementary": [
    "a100-47* 47.000 -7.814 44.316",
    "a280-47 44.434 12.411 -46.581",
    "a100-80 70.227 -8.645 46.895",
    "b260-63 68.463 4.743 -40.142",
    "b100-30 25.535 -4.678 49.368",
    "a280-30 29.462 3.312 -46.753"
  ],
  "from a paint, split complementary": [
    "b220-63* 63.000 -20.460 -21.941",
    "c0-63 58.751 29.169 6.002",
    "c60-63 67.638 9.512 28.089",
    "a220-80 86.195 -23.133 -22.185",
    "b0-80 85.504 25.070 9.301",
    "b60-80 91.707 4.716 26.496"
  ],
  "locked slots 3 and 1, square": [
    "c100-80 81.581 -9.457 16.130",
    "c200-80* 80.000 -16.773 -10.893",
    "c280-80 81.209 9.985 -15.631",
    "b60-30* 81.647 20.010 10.434",
    "b100-80 95.000 -12.758 18.897",
    "c220-80 95.000 -17.904 -11.549"
  ],
  "locked slot 4 of 8, triadic": [
    "a180-30 26.824 -42.727 -1.694",
    "a300-30 24.589 21.142 -45.525",
    "b60-30 25.436 22.854 46.111",
    "a180-47 47.008 -39.413 0.704",
    "a300-47* 47.000 22.500 -38.971",
    "b60-47 43.687 16.228 35.450",
    "a160-30 8.000 -45.829 -0.374",
    "c260-30 8.000 18.517 -41.151"
  ],
  "from a grey": [
    "grey-a* 50.000 2.000 0.000",
    "c20-47 45.538 20.688 19.119",
    "c80-47 51.459 -7.818 25.880",
    "b80-80 73.348 7.583 28.306",
    "a40-80 76.267 23.835 20.578"
  ],
  "from a grey, another seed": [
    "grey-b* 70.000 4.000 0.000",
    "b340-63 67.273 27.270 -0.860",
    "b180-80 93.911 -25.598 -0.223",
    "c340-80 95.000 27.114 0.539",
    "b180-47 45.065 -27.451 -0.836"
  ],
  "from a paint of chroma 8": [
    "c8* 55.000 8.000 0.000",
    "c100-47 53.420 -4.721 7.241",
    "c220-47 53.791 -3.861 -6.676",
    "c320-80 80.978 8.322 -0.708"
  ],
  "from a paint of chroma 7.9": [
    "c79* 55.000 7.990 0.000",
    "b300-47 53.420 19.631 -25.794",
    "c60-47 53.791 12.620 26.023",
    "b160-80 80.978 -31.319 0.379"
  ],
  "hex start": [
    "b140-47 52.000 -32.909 19.000",
    "b260-47 54.113 3.477 -37.872",
    "b20-47 54.810 29.228 16.193",
    "b140-80 74.100 -33.232 16.730",
    "c260-80 74.549 2.590 -32.752"
  ],
  "hex start of a grey": [
    "grey-a 52.000 3.000 0.000",
    "b180-47 52.091 -31.253 5.133",
    "b220-47 47.638 -17.550 -20.502",
    "b180-80 74.326 -30.090 -12.797"
  ],
  "brands b only, random start": [
    "b0-30 30.000 29.776 3.656",
    "b120-30 32.589 -17.688 28.406",
    "b240-30 33.436 -11.376 -32.368",
    "b340-63 55.008 26.137 2.736",
    "b140-63 56.186 -22.856 24.861",
    "b260-47 51.687 -7.858 -24.775"
  ],
  "brand c left out": [
    "a320-30 30.000 34.472 -28.925",
    "a60-30 34.396 26.111 37.763",
    "a140-30 33.666 -36.688 32.784",
    "a240-30 30.782 -30.417 -40.085",
    "b320-63 58.003 31.931 -25.517",
    "a60-63 56.053 27.492 33.003"
  ],
  "random colours": [
    "b340-30 30.000 29.231 -6.749",
    "a140-47 47.000 -34.472 28.925",
    "c200-80 80.000 -16.773 -10.893",
    "a80-47 47.000 7.814 44.316",
    "c100-30 30.000 -7.815 18.410",
    "a100-63 63.000 -7.814 44.316"
  ],
  "random colours from a paint with a lock": [
    "a40-30* 30.000 34.472 28.925",
    "c200-63 63.000 -16.773 -10.893",
    "b280-63 63.000 8.771 -28.689",
    "b320-80* 80.000 25.160 -16.339",
    "c120-80 80.000 -13.640 14.627",
    "a260-30 30.000 -7.814 -44.316"
  ],
  "random colours from a hex": [
    "b240-47 47.000 -11.722 -27.615",
    "b200-30 30.000 -26.730 -13.620",
    "a60-30 30.000 22.500 38.971",
    "b320-63 63.000 25.160 -16.339"
  ]
}

describe('generatePalette, exact results', () => {
  it.each(scenarios)('%s', (name, run) => {
    expect(snap(run())).toEqual(EXPECTED[name])
  })

  it('picks the harmony for "any" from the seed', () => {
    const picked = Array.from({ length: 12 }, (_, i) => generatePalette(base({ seed: i + 1, harmony: 'any' })).harmony)
    expect(picked).toEqual(['triadic', 'triadic', 'triadic', 'square', 'triadic', 'analogous', 'complementary', 'complementary', 'complementary', 'analogous', 'analogous', 'split-complementary'])
  })
})

describe('generatePalette, which paints are used', () => {
  const pair = (second: Partial<Paint>, first: Partial<Paint> = {}) => [
    make('x', 'a', { L: 50, C: 40, h: 0 }, first),
    make('y', 'a', { L: 50, C: 40, h: 120 }, second),
  ]
  const both = (over: Partial<PaletteInput<PaintWithLab>>) =>
    (['triadic', 'random'] as const).map((harmony) => generatePalette(base({ harmony, size: 2, ...over })))

  it('uses paints that are plain, primers or of unknown type', () => {
    for (const type of ['paint', 'primer', null]) {
      for (const p of both({ paints: pair({ type }, { type }) })) expect(p.slots.map((s) => s.paint.id).sort()).toEqual(['x', 'y'])
    }
  })

  it('leaves out every see-through type', () => {
    for (const type of ['wash', 'contrast', 'glaze', 'ink']) {
      for (const p of both({ paints: pair({ type }) })) expect(p.slots.map((s) => s.paint.id)).toEqual(['x'])
    }
  })

  it('leaves out a metallic unless the palette starts from one', () => {
    const metal = pair({ finish: 'metallic' })
    for (const p of both({ paints: metal, from: metal[0] })) expect(p.slots.map((s) => s.paint.id)).toEqual(['x'])
    const bothMetal = pair({ finish: 'metallic' }, { finish: 'metallic' })
    for (const p of both({ paints: bothMetal, from: bothMetal[0] })) expect(p.slots.map((s) => s.paint.id)).toEqual(['x', 'y'])
  })

  it('starts a random-start palette from a colourful, non-metallic paint', () => {
    const paints = [
      make('grey', 'a', { L: 50, C: 10, h: 0 }),
      make('metal', 'a', { L: 50, C: 40, h: 60 }, { finish: 'metallic' }),
      make('vivid', 'a', { L: 50, C: 30, h: 200 }),
    ]
    for (let seed = 1; seed <= 30; seed++) {
      const slot = generatePalette(base({ paints, seed, size: 3 })).slots[0]!
      expect([slot.paint.id, slot.locked]).toEqual(['vivid', false])
    }
  })

  it('counts a chroma of exactly 15 as colourful', () => {
    const edge = { ...make('edge', 'a', { L: 50, C: 15, h: 0 }), lab: { L: 50, a: 15, b: 0 } }
    const paints = [make('grey', 'a', { L: 50, C: 14.9, h: 0 }), edge]
    for (let seed = 1; seed <= 10; seed++) expect(generatePalette(base({ paints, seed, size: 2 })).slots[0]!.paint.id).toBe('edge')
  })

  it('starts from a paint of the chosen brands, and none of the left-out ones', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const harmony of ['triadic', 'square', 'any'] as const) {
        const only = generatePalette(base({ seed, harmony, brands: ['b'] }))
        expect(only.slots.map((s) => s.paint.brand)).toEqual(['b', 'b', 'b', 'b', 'b'])
        const left = generatePalette(base({ seed, harmony, excludeBrands: ['a', 'c'] }))
        expect(left.slots.map((s) => s.paint.brand)).toEqual(['b', 'b', 'b', 'b', 'b'])
      }
    }
  })

  it('starts from a grey of the chosen brand when it has nothing colourful', () => {
    const paints = [make('vivid', 'a', { L: 50, C: 30, h: 200 }), make('grey', 'b', { L: 50, C: 5, h: 0 })]
    const p = generatePalette(base({ paints, brands: ['b'], size: 3 }))
    expect(p.slots.map((s) => s.paint.id)).toEqual(['grey'])
  })

  it('still starts from the first paint when no paint is in the chosen brands', () => {
    const p = generatePalette(base({ brands: ['none'], size: 3 }))
    expect(p.slots.map((s) => s.paint.id)).toEqual([catalogue[0]!.id])
  })

  it('stops at the first slot it cannot fill', () => {
    const lock = new Map([[1, byId('a40-30')]])
    for (const harmony of ['triadic', 'random'] as const) {
      const p = generatePalette(base({ harmony, brands: ['none'], locked: lock, size: 3 }))
      expect(p.slots.map((s) => s.paint.id)).toEqual([])
    }
  })
})
