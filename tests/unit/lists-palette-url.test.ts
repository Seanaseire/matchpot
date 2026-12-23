import { describe, expect, it } from 'vitest'

import { paletteHref, parsePaletteQuery } from '@/lib/palette-url'

const known = {
  paint: (id: string) => /^ok-\d$/.test(id) || id === 'start',
  brand: (id: string) => ['citadel', 'vallejo'].includes(id),
}
const everything = { paint: () => true, brand: () => true }
const five = 'ok-0,ok-1,ok-2,ok-3,ok-4'

describe('parsePaletteQuery lists', () => {
  it('trims ids and skips empty ones', () => {
    expect(parsePaletteQuery({ p: ' ok-0 , ,ok-1,' }, known).paints).toEqual(['ok-0', 'ok-1'])
    expect(parsePaletteQuery({ b: ' citadel ,, vallejo,', xb: ',' }, known)).toMatchObject({ brands: ['citadel', 'vallejo'], excludeBrands: [] })
  })

  it('reads nothing from parameters that are missing, whatever the checks accept', () => {
    expect(parsePaletteQuery({}, everything)).toEqual({
      paints: [],
      locked: [],
      harmony: 'random',
      brands: [],
      excludeBrands: [],
      made: undefined,
      size: 5,
      gen: undefined,
      from: undefined,
      hex: undefined,
      saved: undefined,
      own: undefined,
    })
  })

  it('accepts 10 paints and refuses 11', () => {
    const ten = Array.from({ length: 10 }, (_, i) => `ok-${i}`)
    expect(parsePaletteQuery({ p: ten.join(',') }, known)).toMatchObject({ paints: ten, size: 10 })
    expect(parsePaletteQuery({ p: [...ten, 'ok-0'].join(',') }, known).paints).toEqual([])
  })

  it('keeps a lock on the last slot only', () => {
    expect(parsePaletteQuery({ p: five, lock: '4,5,3' }, known).locked).toEqual([3, 4])
    expect(parsePaletteQuery({ lock: '0' }, known).locked).toEqual([])
  })
})

describe('parsePaletteQuery harmony made', () => {
  it('reads the harmony that any chose, and drops an unknown one', () => {
    expect(parsePaletteQuery({ h: 'any', made: 'triadic' }, known)).toMatchObject({ harmony: 'any', made: 'triadic' })
    expect(parsePaletteQuery({ h: 'any', made: 'rainbow' }, known).made).toBeUndefined()
  })
})

describe('parsePaletteQuery numbers and ids', () => {
  const gen = (v: string) => parsePaletteQuery({ gen: v }, known).gen

  it('takes a seed from 0 up to 2^32 - 1', () => {
    expect(gen('0')).toBe(0)
    expect(gen('1')).toBe(1)
    expect(gen('4294967295')).toBe(4294967295)
    expect(gen('4294967296')).toBeUndefined()
    expect(gen('-1')).toBeUndefined()
    expect(gen('1.5')).toBeUndefined()
    expect(gen('x')).toBeUndefined()
  })

  it('takes a saved id of 1 to 40 lower case letters and digits', () => {
    const saved = (v: string) => parsePaletteQuery({ saved: v }, known).saved
    expect(saved('a')).toBe('a')
    expect(saved('a'.repeat(40))).toBe('a'.repeat(40))
    expect(saved('a'.repeat(41))).toBeUndefined()
    expect(saved('abc!')).toBeUndefined()
    expect(saved('!abc')).toBeUndefined()
    expect(saved('ABC')).toBeUndefined()
    expect(saved('')).toBeUndefined()
  })
})

describe('paletteHref lists', () => {
  it('joins brands and excluded brands with commas, and escapes them', () => {
    expect(paletteHref({ brands: ['citadel', 'vallejo'], excludeBrands: ['a b', 'c'] })).toBe('/palette?xb=a%20b,c&b=citadel,vallejo')
    expect(paletteHref({ brands: ['citadel'] })).toBe('/palette?b=citadel')
  })

  it('writes every part in order', () => {
    expect(
      paletteHref({ paints: ['a', 'b', 'c'], locked: [0, 2], harmony: 'any', made: 'triadic', excludeBrands: ['x'], brands: ['y'], from: 'start', hex: 'A32F26', size: 4, gen: 0, saved: 's1', own: true }),
    ).toBe('/palette?p=a,b,c&lock=0,2&h=any&made=triadic&xb=x&b=y&from=start&hex=A32F26&n=4&gen=0&saved=s1&own=1')
  })
})