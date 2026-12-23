import { describe, expect, it } from 'vitest'

import { paletteHref, parsePaletteQuery } from '@/lib/palette-url'

const known = {
  paint: (id: string) => /^ok-\d$/.test(id) || id === 'start',
  brand: (id: string) => ['citadel', 'vallejo'].includes(id),
}
const five = 'ok-0,ok-1,ok-2,ok-3,ok-4'

describe('parsePaletteQuery', () => {
  it('reads a shown palette', () => {
    const q = parsePaletteQuery({ p: five, lock: '2,0', h: 'triadic', b: 'vallejo,citadel' }, known)
    expect(q).toMatchObject({
      paints: ['ok-0', 'ok-1', 'ok-2', 'ok-3', 'ok-4'],
      locked: [0, 2],
      harmony: 'triadic',
      brands: ['vallejo', 'citadel'],
    })
    expect(q.gen).toBeUndefined()
  })

  it('treats a palette with unknown paints as no palette', () => {
    expect(parsePaletteQuery({ p: 'ok-0,ok-1,nope,ok-3,ok-4' }, known).paints).toEqual([])
  })

  it('reads the saved palette id, and drops odd ones', () => {
    expect(parsePaletteQuery({ p: five, saved: 'cmxruccpu0001w9mk62mxp2ki' }, known).saved).toBe('cmxruccpu0001w9mk62mxp2ki')
    expect(parsePaletteQuery({ p: five, saved: '../x' }, known).saved).toBeUndefined()
    expect(paletteHref({ paints: ['a', 'b'], saved: 'abc' })).toBe('/palette?p=a,b&saved=abc')
  })

  it('drops bad values', () => {
    const q = parsePaletteQuery({ p: five, lock: '9,x,-1,1', h: 'rainbow', b: 'nope,citadel', gen: '-3', from: 'nope', hex: 'zz' }, known)
    expect(q.locked).toEqual([1])
    expect(q.harmony).toBe('random')
    expect(q.brands).toEqual(['citadel'])
    expect(q.gen).toBeUndefined()
    expect(q.from).toBeUndefined()
    expect(q.hex).toBeUndefined()
  })

  it('reads a build request', () => {
    const q = parsePaletteQuery({ gen: '42', from: 'start', hex: '#a32f26' }, known)
    expect(q).toMatchObject({ gen: 42, from: 'start', hex: 'A32F26' })
  })

  it('accepts 2 to 10 paints and reads the size', () => {
    expect(parsePaletteQuery({ p: 'ok-0,ok-1' }, known)).toMatchObject({ paints: ['ok-0', 'ok-1'], size: 2 })
    expect(parsePaletteQuery({ p: 'ok-0' }, known).paints).toEqual([])
    expect(parsePaletteQuery({ p: Array(11).fill('ok-1').join(',') }, known).paints).toEqual([])
    expect(parsePaletteQuery({ p: five, n: '6' }, known).size).toBe(6)
    expect(parsePaletteQuery({ n: '50' }, known).size).toBe(10)
    expect(parsePaletteQuery({}, known).size).toBe(5)
  })

  it('defaults to random colours, and reads any', () => {
    expect(parsePaletteQuery({}, known).harmony).toBe('random')
    expect(parsePaletteQuery({ h: 'any' }, known).harmony).toBe('any')
    expect(parsePaletteQuery({ h: 'random' }, known).harmony).toBe('random')
  })

  it('ignores repeated parameters', () => {
    expect(parsePaletteQuery({ h: ['triadic', 'square'] }, known).harmony).toBe('random')
  })
})

describe('paletteHref', () => {
  it('round-trips through parsePaletteQuery', () => {
    const q = parsePaletteQuery({ p: five, lock: '1,3', h: 'square', b: 'citadel' }, known)
    expect(parsePaletteQuery(Object.fromEntries(new URLSearchParams(paletteHref(q).split('?')[1])), known)).toEqual(q)
  })

  it('adds n only when the size differs from the paints shown', () => {
    expect(paletteHref({ paints: ['a', 'b', 'c'], size: 3 })).toBe('/palette?p=a,b,c')
    expect(paletteHref({ paints: ['a', 'b', 'c'], size: 4 })).toBe('/palette?p=a,b,c&n=4')
    expect(paletteHref({ size: 5 })).toBe('/palette')
    expect(paletteHref({ size: 8 })).toBe('/palette?n=8')
  })

  it('leaves out defaults', () => {
    expect(paletteHref({ harmony: 'random', brands: [], locked: [] })).toBe('/palette')
    expect(paletteHref({ harmony: 'any' })).toBe('/palette?h=any')
    expect(paletteHref({ gen: 7, from: 'start' })).toBe('/palette?from=start&gen=7')
  })

  it('keeps the harmony that "any" chose', () => {
    expect(paletteHref({ harmony: 'any', made: 'triadic' })).toBe('/palette?h=any&made=triadic')
    expect(paletteHref({ harmony: 'square', made: 'triadic' })).toBe('/palette?h=square')
  })
})

describe('excluded brands in the URL', () => {
  const known = { paint: () => true, brand: (id: string) => ['citadel', 'vallejo', 'tamiya'].includes(id) }
  it('reads xb, drops unknown ones, and lets a chosen brand win', () => {
    expect(parsePaletteQuery({ xb: 'citadel,nope' }, known).excludeBrands).toEqual(['citadel'])
    expect(parsePaletteQuery({ b: 'vallejo', xb: 'vallejo,tamiya' }, known).excludeBrands).toEqual(['tamiya'])
  })
  it('writes xb only when set', () => {
    expect(paletteHref({ excludeBrands: ['citadel'] })).toBe('/palette?xb=citadel')
    expect(paletteHref({ excludeBrands: [] })).toBe('/palette')
  })
})