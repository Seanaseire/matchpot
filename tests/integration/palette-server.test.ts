import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { deltaE2000 } from '@/lib/colour/ciede2000'
import { findHarmonies } from '@/lib/colour/harmony'
import { db } from '@/lib/db'
import { compare } from '@/server/compare'
import { complementOf, nearestPaints } from '@/server/palette'
import { getCatalogue, type Catalogue } from '@/server/queries/paints'

import { resetDatabase } from './db'
import { seedCatalogue } from './fixtures'

// Survivors of the mutation run on compare.ts, palette.ts and queries/paints.ts. The catalogue
// is small and fixed, so every list can be checked whole.

const RED = 'citadel-base-red'
const BLUE = 'citadel-base-blue'
const paintRow = (id: string, brandId: string, name: string, hex: string, finish = 'matt', type = 'paint') => ({ id, brandId, name, hex, finish, type })

let catalogue: Catalogue

beforeAll(async () => {
  await resetDatabase()
  await seedCatalogue([
    paintRow(RED, 'citadel', 'Base Red', '#9A1115'),
    paintRow('vallejo-same-red', 'vallejo', 'Same Red', '#9A1216'),
    paintRow('vallejo-near-red', 'vallejo', 'Near Red', '#A41A1E'),
    paintRow('vallejo-red-metal', 'vallejo', 'Red Metal', '#A8222A', 'metallic'),
    paintRow('citadel-near-red', 'citadel', 'Near Red', '#A01C20'),
    paintRow('citadel-other-red', 'citadel', 'Other Red', '#92161A'),
    // The same name as the target in another range: not an alternative to itself.
    paintRow('citadel-base-red-air', 'citadel', 'Base Red', '#9A1115'),
    paintRow(BLUE, 'citadel', 'Base Blue', '#0D407F'),
    paintRow('vallejo-blue-exact', 'vallejo', 'Blue Exact', '#0E4180'),
    paintRow('vallejo-blue-close', 'vallejo', 'Blue Close', '#1A4C8C'),
    paintRow('citadel-green', 'citadel', 'Green', '#00401F'),
    paintRow('vallejo-yellow', 'vallejo', 'Yellow', '#FBB81C'),
  ])
  catalogue = await getCatalogue()
})
afterAll(() => db.$disconnect())

const paint = (id: string) => catalogue.byId.get(id)!
const ids = (list: Array<{ paint: { id: string } }>) => list.map((m) => m.paint.id)

describe('compare', () => {
  it('has the exact and close matches the other tests rely on', () => {
    const c = compare(catalogue, { lab: paint(RED).lab }, undefined)
    expect(ids(c.result.exact).sort()).toEqual([RED, 'citadel-base-red-air', 'vallejo-same-red'])
    expect(ids(c.result.close).sort()).toEqual(['citadel-near-red', 'citadel-other-red', 'vallejo-near-red', 'vallejo-red-metal'])
  })

  it('keeps both exact and close matches of the chosen brand', () => {
    const c = compare(catalogue, { lab: paint(RED).lab }, 'citadel')
    expect(c.activeBrand).toBe('citadel')
    expect(ids(c.result.exact).sort()).toEqual([RED, 'citadel-base-red-air'])
    expect(ids(c.result.close).sort()).toEqual(['citadel-near-red', 'citadel-other-red'])
    expect(c.closeTotal).toBe(2)
  })

  it('keeps close matches of the chosen type', () => {
    const lab = paint(RED).lab
    const metal = compare(catalogue, { lab }, undefined, null, 'metallic')
    expect(ids(metal.result.exact)).toEqual([])
    expect(ids(metal.result.close)).toEqual(['vallejo-red-metal'])
    const plain = compare(catalogue, { lab }, undefined, null, 'no-metallic')
    expect(ids(plain.result.close).sort()).toEqual(['citadel-near-red', 'citadel-other-red', 'vallejo-near-red'])
  })

  it('offers fallbacks only for a paint with no matches before any filter', () => {
    const c = compare(catalogue, { lab: paint(BLUE).lab, paint: paint(BLUE) }, undefined)
    expect(ids(c.result.exact)).toEqual(['vallejo-blue-exact'])
    expect(ids(c.result.close)).toEqual(['vallejo-blue-close'])
    expect(c.fallbacks).toBeNull()
    expect(c.brands).toEqual([{ id: 'vallejo', name: 'Vallejo', count: 2 }])
  })
})

describe('palette', () => {
  it('starts a palette with the complementary pick of the harmonies, not another harmony', () => {
    let differing = 0
    for (const id of [RED, BLUE, 'vallejo-yellow', 'citadel-green']) {
      const harmonies = findHarmonies({ lab: paint(id).lab, paint: paint(id) }, catalogue.paints)!
      const complementary = harmonies.find((h) => h.id === 'complementary')!.picks[0]!.paint
      const split = harmonies.find((h) => h.id === 'split-complementary')!.picks[0]!.paint
      if (complementary.id !== split.id) differing++
      expect(complementOf(catalogue, paint(id))).toBe(complementary)
    }
    expect(differing).toBeGreaterThan(0)
  })

  it('gives null when no second colour exists', () => {
    const only = paint('citadel-green')
    expect(complementOf({ paints: [only], byId: new Map([[only.id, only]]), brands: [] }, only)).toBeNull()
  })

  it('lists the nearest paints of any brand, closest first, with distances to one decimal', () => {
    const red = paint(RED)
    const near = nearestPaints(catalogue, red, { brands: [], owned: null, exclude: [] })
    const expected = ['vallejo-same-red', 'citadel-other-red', 'citadel-near-red', 'vallejo-near-red']
      .map((id) => ({ id, distance: Math.round(deltaE2000(red.lab, paint(id).lab) * 10) / 10 }))
    expect(near.map(({ id, distance }) => ({ id, distance }))).toEqual(expected.sort((a, b) => a.distance - b.distance))
    expect(near.some((n) => n.distance > 0 && n.distance !== Math.round(n.distance))).toBe(true)
  })

  it('shows each brand and name once, ignoring case', () => {
    const red = paint(RED)
    const near = paint('vallejo-near-red')
    // "Straße" and "STRASSE" are different names, but the same in upper case.
    const copies = [{ ...near, id: 'v-strasse-1', name: 'Straße Red' }, { ...near, id: 'v-strasse-2', name: 'STRASSE RED' }, { ...near, id: 'v-strasse-3', name: 'straße red' }]
    const paints = [red, ...copies]
    const mini = { paints, byId: new Map(paints.map((p) => [p.id, p])), brands: catalogue.brands }
    expect(nearestPaints(mini, red, { brands: [], owned: null, exclude: [] }).map((n) => n.id)).toEqual(['v-strasse-1', 'v-strasse-2'])
  })

  it('applies the brand choices to the nearest paints', () => {    const red = paint(RED)
    const ofBrands = (o: { brands: string[]; excludeBrands?: string[] }) => nearestPaints(catalogue, red, { ...o, owned: null, exclude: [] }).map((n) => n.id)
    expect(ofBrands({ brands: ['citadel'] })).toEqual(['citadel-other-red', 'citadel-near-red'])
    expect(ofBrands({ brands: [], excludeBrands: ['citadel'] })).toEqual(['vallejo-same-red', 'vallejo-near-red'])
  })
})

describe('the catalogue cache', () => {
  it('does not look for changes again within two minutes', async () => {
    await getCatalogue()
    await db.paint.create({ data: { id: 'citadel-late', brandId: 'citadel', name: 'Late', hex: '#808080', labL: 53.6, labA: 0, labB: 0, source: 'test' } })
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect((await getCatalogue()).byId.has('citadel-late')).toBe(false)
  })
})
