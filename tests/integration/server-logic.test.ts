import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { deltaE2000 } from '@/lib/colour/ciede2000'
import { hexToLab } from '@/lib/colour/convert'
import { db } from '@/lib/db'
import { CLOSE_LIMIT, compare } from '@/server/compare'
import { buildPalette, complementOf, NEAREST_MAX, nearestPaints, readPaletteQuery, shownPalette } from '@/server/palette'
import { getCatalogue, type Catalogue } from '@/server/queries/paints'

import { resetDatabase } from './db'
import { PAINTS, seedCatalogue } from './fixtures'

// compare.ts and palette.ts are pure over the catalogue. They run here, on a catalogue loaded
// from the test database, because they are server-only modules.

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase()

/** 36 reds a close match (not exact) from Mephiston Red (#9A1115), alternating brands. */
const target = hexToLab('#9A1115')
const closeHexes: string[] = []
for (let r = 0x80; r <= 0xb4 && closeHexes.length < 36; r += 4) {
  for (let g = 0x08; g <= 0x28 && closeHexes.length < 36; g += 4) {
    const h = hex(r, g, 0x15)
    const d = deltaE2000(target, hexToLab(h))
    if (d > 3 && d < 7) closeHexes.push(h)
  }
}
const closeReds = closeHexes.map((h, i) => ({
  id: `${i % 2 ? 'vallejo' : 'citadel'}-close-${i}`,
  brandId: i % 2 ? 'vallejo' : 'citadel',
  name: `Close red ${i}`,
  hex: h,
  type: 'paint',
  finish: 'matt',
}))

let catalogue: Catalogue

beforeAll(async () => {
  await resetDatabase()
  await seedCatalogue([
    ...PAINTS,
    ...closeReds,
    { id: 'vallejo-exact-red', brandId: 'vallejo', name: 'Exact Red', hex: '#9A1216', type: 'paint', finish: 'matt' },
    { id: 'vallejo-red-metal', brandId: 'vallejo', name: 'Red Metal', hex: '#9C1418', type: 'paint', finish: 'metallic' },
    { id: 'vallejo-red-wash', brandId: 'vallejo', name: 'Red Wash', hex: '#9B1316', type: 'wash', finish: 'gloss' },
    // The same paint in another range, which is not an alternative to itself.
    { id: 'citadel-mephiston-red-air', brandId: 'citadel', name: 'Mephiston Red', hex: '#9A1115', range: 'Air', type: 'paint', finish: 'matt' },
    { id: 'citadel-lonely-contrast', brandId: 'citadel', name: 'Lonely Contrast', hex: '#20A0C0', type: 'contrast', finish: 'matt' },
    { id: 'citadel-grey', brandId: 'citadel', name: 'Grey', hex: '#808080', type: 'paint', finish: 'matt' },
  ])
  catalogue = await getCatalogue()
})
afterAll(() => db.$disconnect())

const paint = (id: string) => catalogue.byId.get(id)!
const RED = 'citadel-mephiston-red'

describe('compare', () => {
  it('matches a paint against other brands: exact first, close ones cut at the limit, and the filters on offer', () => {
    const c = compare(catalogue, { lab: paint(RED).lab, paint: paint(RED) }, undefined)
    expect(c.result.exact.map((m) => m.paint.id)).toContain('vallejo-exact-red')
    expect(c.result.exact.concat(c.result.close).every((m) => m.paint.brand !== 'citadel')).toBe(true)
    expect(c.closeTotal).toBeGreaterThan(0)
    expect(c.brands).toEqual([{ id: 'vallejo', name: 'Vallejo', count: c.result.exact.length + c.closeTotal }])
    expect(c).toMatchObject({ activeBrand: null, ownedOnly: false, ownedCount: null, activeKind: null, fallbacks: null })
    expect(c.harmonies?.map((h) => h.id)).toContain('complementary')
  })

  it('cuts close matches at CLOSE_LIMIT but counts them all', () => {
    const c = compare(catalogue, { lab: paint(RED).lab }, undefined)
    expect(c.closeTotal).toBeGreaterThan(CLOSE_LIMIT)
    expect(c.result.close).toHaveLength(CLOSE_LIMIT)
    // A colour, not a paint: every brand counts, metallics and washes included.
    expect(c.brands.map((b) => b.id)).toEqual(['citadel', 'vallejo'])
    expect(c.kinds).toEqual(['metallic', 'no-metallic', 'wash', 'no-wash'])
  })

  it('filters by brand, ignoring unknown or repeated values', () => {
    const lab = paint(RED).lab
    const only = compare(catalogue, { lab }, 'citadel')
    expect(only.activeBrand).toBe('citadel')
    expect([...only.result.exact, ...only.result.close].every((m) => m.paint.brand === 'citadel')).toBe(true)
    expect(compare(catalogue, { lab }, 'nobody').activeBrand).toBeNull()
    expect(compare(catalogue, { lab }, ['citadel', 'vallejo']).activeBrand).toBeNull()
  })

  it('filters by type, then by brand within it', () => {
    const lab = paint(RED).lab
    const metal = compare(catalogue, { lab }, undefined, null, 'metallic')
    expect(metal.activeKind).toBe('metallic')
    expect([...metal.result.exact, ...metal.result.close].map((m) => m.paint.id)).toEqual(['vallejo-red-metal'])
    expect(metal.brands).toEqual([{ id: 'vallejo', name: 'Vallejo', count: 1 }])
    const noWash = compare(catalogue, { lab }, undefined, null, 'no-wash')
    expect([...noWash.result.exact, ...noWash.result.close].some((m) => m.paint.type === 'wash')).toBe(false)
    expect(compare(catalogue, { lab }, undefined, null, 'sparkly').activeKind).toBeNull()
  })

  it('counts owned matches, and shows only those when asked', () => {
    const owned = new Set(['vallejo-exact-red', 'vallejo-close-1', 'citadel-nuln-oil'])
    const all = compare(catalogue, { lab: paint(RED).lab, paint: paint(RED) }, undefined, { owned, ownParam: undefined })
    expect(all).toMatchObject({ ownedOnly: false, ownedCount: 2 })
    const mine = compare(catalogue, { lab: paint(RED).lab, paint: paint(RED) }, undefined, { owned, ownParam: '1' })
    expect(mine.ownedOnly).toBe(true)
    expect([...mine.result.exact, ...mine.result.close].map((m) => m.paint.id).sort()).toEqual(['vallejo-close-1', 'vallejo-exact-red'])
    expect(mine.kinds).toEqual([])
  })

  it('offers fallbacks for a paint with no matches, and no harmonies for a grey', () => {
    const lonely = paint('citadel-lonely-contrast')
    const c = compare(catalogue, { lab: lonely.lab, paint: lonely }, undefined)
    expect(c.result).toEqual({ exact: [], close: [] })
    expect(c.fallbacks).not.toBeNull()
    expect(compare(catalogue, { lab: paint('citadel-grey').lab }, undefined).harmonies).toBeNull()
  })
})

describe('palette', () => {
  it('reads a palette query against the catalogue, dropping unknown paints and brands', () => {
    const q = readPaletteQuery(catalogue, { p: `${RED},citadel-caliban-green`, b: 'citadel,nobody', xb: 'vallejo', from: 'not-a-paint' })
    expect(q).toMatchObject({ paints: [RED, 'citadel-caliban-green'], brands: ['citadel'], excludeBrands: ['vallejo'], from: undefined })
    expect(readPaletteQuery(catalogue, { p: `${RED},gone` }).paints).toEqual([])
  })

  it('finds a complementary colour from the harmonies, or from the generator for a grey', () => {
    const red = complementOf(catalogue, paint(RED))
    expect(red).not.toBeNull()
    expect(red!.id).not.toBe(RED)
    const grey = complementOf(catalogue, paint('citadel-grey'))
    expect(grey).not.toBeNull()
    expect(grey!.id).not.toBe('citadel-grey')
  })

  it('lists the nearest paints: other paints only, one per name, within the brand and owned choices', () => {
    const red = paint(RED)
    const near = nearestPaints(catalogue, red, { brands: [], owned: null, exclude: [] })
    expect(near).toHaveLength(NEAREST_MAX)
    expect(near.map((n) => n.id)).not.toContain('citadel-mephiston-red-air')
    expect(near.every((n, i) => i === 0 || n.distance >= near[i - 1]!.distance)).toBe(true)
    expect(near.every((n) => Number.isInteger(n.distance * 10))).toBe(true)
    expect(near[0]).toMatchObject({ locked: false, brandName: expect.any(String), hex: expect.stringMatching(/^#/) })

    expect(nearestPaints(catalogue, red, { brands: ['citadel'], owned: null, exclude: [] }).every((n) => n.id.startsWith('citadel-'))).toBe(true)
    expect(nearestPaints(catalogue, red, { brands: [], excludeBrands: ['vallejo'], owned: null, exclude: [] }).every((n) => n.id.startsWith('citadel-'))).toBe(true)
    expect(nearestPaints(catalogue, red, { brands: [], owned: new Set(['vallejo-close-3']), exclude: [] }).map((n) => n.id)).toEqual(['vallejo-close-3'])
    const first = near[0]!.id
    expect(nearestPaints(catalogue, red, { brands: [], owned: null, exclude: [first] }).map((n) => n.id)).not.toContain(first)
  })

  it('shows a shared palette as given, with the harmony it was made with', () => {
    const q = readPaletteQuery(catalogue, { p: `${RED},citadel-caliban-green`, lock: '1', h: 'complementary' })
    expect(shownPalette(catalogue, q)).toEqual({
      slots: [expect.objectContaining({ id: RED, locked: false }), expect.objectContaining({ id: 'citadel-caliban-green', locked: true })],
      made: 'complementary',
    })
    expect(shownPalette(catalogue, readPaletteQuery(catalogue, { p: `${RED},citadel-caliban-green`, h: 'any', made: 'triadic' })).made).toBe('triadic')
    expect(shownPalette(catalogue, readPaletteQuery(catalogue, { p: `${RED},citadel-caliban-green`, h: 'any' })).made).toBeNull()
    expect(shownPalette(catalogue, readPaletteQuery(catalogue, { p: `${RED},citadel-caliban-green` })).made).toBeNull()
  })

  it('builds a palette keeping locked colours, from a paint or a colour, and from owned paints only when asked', () => {
    const locked = buildPalette(catalogue, readPaletteQuery(catalogue, { p: `${RED},citadel-caliban-green,citadel-macragge-blue`, lock: '0', h: 'triadic', gen: '5' }))
    expect(locked!.slots[0]).toMatchObject({ id: RED, locked: true })
    expect(locked!.slots).toHaveLength(3)
    expect(locked!.made).toBe('triadic')

    expect(buildPalette(catalogue, readPaletteQuery(catalogue, { from: RED, h: 'complementary', n: '2', gen: '1' }))!.slots[0]!.id).toBe(RED)
    const fromHex = buildPalette(catalogue, readPaletteQuery(catalogue, { hex: '20a0c0', h: 'analogous', n: '3', gen: '1' }))!
    expect(fromHex.slots).toHaveLength(3)
    expect(hexToLab(fromHex.slots[0]!.hex)).toBeDefined()

    const owned = new Set(closeReds.slice(0, 6).map((p) => p.id))
    const mine = buildPalette(catalogue, readPaletteQuery(catalogue, { own: '1', n: '3', gen: '2' }), owned)
    expect(mine!.slots.every((s) => owned.has(s.id))).toBe(true)
    // Not enough owned paints for the size asked: no palette.
    expect(buildPalette(catalogue, readPaletteQuery(catalogue, { own: '1', n: '8', gen: '2' }), owned)).toBeNull()
    // Without a collection, own=1 uses every paint.
    expect(buildPalette(catalogue, readPaletteQuery(catalogue, { own: '1', n: '3' }), null)!.slots).toHaveLength(3)
  })
})
