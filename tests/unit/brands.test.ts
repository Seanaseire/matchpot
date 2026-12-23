import { describe, expect, it } from 'vitest'

import { brandSections, brandsOf, searchBrands, type BrandSummary } from '@/lib/brands'
import { withLab } from '@/lib/colour/match'
import type { SearchablePaint } from '@/lib/search'

const paint = (id: string, name: string, extra: Partial<SearchablePaint> = {}): SearchablePaint => ({
  ...withLab({ id, brand: 'citadel', range: 'Base', name, code: null, hex: '#000000', finish: null, type: null }),
  brandName: 'Citadel',
  brandAliases: ['Games Workshop', 'GW'],
  ...extra,
})
const tamiya = { brand: 'tamiya', brandName: 'Tamiya', brandAliases: [] as string[] }
const army = { brand: 'army-painter', brandName: 'Army Painter', brandAliases: ['The Army Painter'] }

describe('brandsOf', () => {
  const paints = [paint('a', 'A'), paint('b', 'B'), paint('t', 'T', tamiya), paint('p', 'P', army)]

  it('lists each brand once, by name, with its paint count and other names', () => {
    expect(brandsOf(paints)).toEqual([
      { id: 'army-painter', name: 'Army Painter', aliases: ['The Army Painter'], count: 1 },
      { id: 'citadel', name: 'Citadel', aliases: ['Games Workshop', 'GW'], count: 2 },
      { id: 'tamiya', name: 'Tamiya', aliases: [], count: 1 },
    ])
  })

  it('works the list out once for the same catalogue, and again for a new one', () => {
    expect(brandsOf(paints)).toBe(brandsOf(paints))
    expect(brandsOf([...paints])).not.toBe(brandsOf(paints))
    expect(brandsOf([])).toEqual([])
  })
})

describe('searchBrands', () => {
  const brands: BrandSummary[] = [
    { id: 'ak-interactive', name: 'AK Interactive', aliases: [], count: 3 },
    { id: 'ak-real-colors', name: 'AK Real Colors', aliases: [], count: 2 },
    { id: 'citadel', name: 'Citadel', aliases: ['Games Workshop', 'GW', 'Warhammer'], count: 9 },
    { id: 'mr-hobby', name: 'Mr Hobby', aliases: ['Mr Color', 'Gunze'], count: 4 },
    { id: 'tamiya', name: 'Tamiya', aliases: [], count: 5 },
  ]
  const ids = (q: string, limit?: number) => searchBrands(brands, q, limit).map((b) => b.id)

  it('finds a brand by its name, ignoring case and accents', () => {
    expect(ids('citadel')).toEqual(['citadel'])
    expect(ids('  CITADEL  ')).toEqual(['citadel'])
    expect(ids('Cïtadel')).toEqual(['citadel'])
  })

  it('finds a brand by another name or its id', () => {
    expect(ids('games workshop')).toEqual(['citadel'])
    expect(ids('gunze')).toEqual(['mr-hobby'])
    expect(ids('ak-real')).toEqual(['ak-real-colors'])
  })

  it('puts brands that start with the query before those that only contain it, then by name', () => {
    expect(ids('ak')).toEqual(['ak-interactive', 'ak-real-colors'])
    expect(ids('mi')).toEqual(['tamiya'])
    expect(ids('ta')).toEqual(['tamiya', 'citadel'])
  })

  it('needs two letters, leaves out hex colours, and keeps to the limit', () => {
    expect(ids('c')).toEqual([])
    expect(ids('')).toEqual([])
    expect(ids('ak', 1)).toEqual(['ak-interactive'])
    expect(ids('#ak')).toEqual([])
    const hexy: BrandSummary[] = [{ id: 'dec', name: 'Decade', aliases: [], count: 1 }]
    // Three letters are words, but six hex digits or a leading # make a colour.
    expect(searchBrands(hexy, 'dec')).toHaveLength(1)
    expect(searchBrands(hexy, 'decade')).toEqual([])
    expect(searchBrands(hexy, '#dec')).toEqual([])
    expect(searchBrands([{ id: 'x', name: 'Cat', aliases: [], count: 1 }], 'cat'.padEnd(120, ' '))).toHaveLength(1)
  })
})

describe('brandSections', () => {
  it('groups by range, ranges by name with no range last, and paints by code then name', () => {
    const sections = brandSections([
      paint('1', 'Zed', { range: 'Layer', code: '10' }),
      paint('2', 'Alpha', { range: 'Layer', code: '2' }),
      paint('3', 'Plain', { range: null }),
      paint('4', 'Beta', { range: 'Base' }),
      paint('5', 'Alpha Base', { range: 'Base' }),
      paint('6', 'Coded', { range: 'Base', code: '1' }),
    ])
    expect(sections.map((s) => [s.range, s.paints.map((p) => p.id)])).toEqual([
      ['Base', ['5', '4', '6']],
      ['Layer', ['2', '1']],
      [null, ['3']],
    ])
  })

  it('keeps the no-range group last whichever order the paints come in', () => {
    const a = brandSections([paint('1', 'A', { range: null }), paint('2', 'B', { range: 'Base' })])
    const b = brandSections([paint('2', 'B', { range: 'Base' }), paint('1', 'A', { range: null })])
    expect(a.map((s) => s.range)).toEqual(['Base', null])
    expect(b.map((s) => s.range)).toEqual(['Base', null])
    expect(brandSections([])).toEqual([])
  })
})
