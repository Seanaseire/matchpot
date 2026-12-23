import { describe, expect, it } from 'vitest'

import { contrastRatio, textColourOn } from '@/lib/colour/contrast'
import { withLab } from '@/lib/colour/match'
import { asHexQuery, closenessLabel, pickRandom, search, type SearchablePaint } from '@/lib/search'

const paint = (id: string, name: string, extra: Partial<SearchablePaint> = {}): SearchablePaint => ({
  ...withLab({ id, brand: 'citadel', range: 'Base', name, code: null, hex: '#000000', finish: null, type: null }),
  brandName: 'Citadel',
  brandAliases: ['Games Workshop', 'Warhammer'],
  ...extra,
})

const paints: SearchablePaint[] = [
  paint('c-abaddon', 'Abaddon Black'),
  paint('c-mephiston', 'Mephiston Red', { hex: '#9A1115' }),
  paint('t-xf-1', 'Flat black', { brand: 'tamiya', brandName: 'Tamiya', brandAliases: [], code: 'XF-1', range: 'Acrylics Mini Flat' }),
  paint('t-xf-58', 'Olive green', { brand: 'tamiya', brandName: 'Tamiya', brandAliases: [], code: 'XF-58', hex: '#1A3B14' }),
  paint('a-black', 'Matt Black', { brand: 'army-painter', brandName: 'Army Painter', brandAliases: ['The Army Painter'], range: 'Warpaints' }),
].map((p) => ({ ...p, ...withLab(p) }))

const ids = (q: string) => search(paints, q).map((s) => (s.kind === 'paint' ? s.paint.id : `colour:${s.hex}`))

describe('search', () => {
  it('returns nothing for an empty query', () => {
    expect(search(paints, '   ')).toEqual([])
  })

  it('finds by code, ranking an exact code first', () => {
    expect(ids('xf-58')[0]).toBe('t-xf-58')
  })

  it('finds by part of a name, ignoring case', () => {
    expect(ids('mephis')).toEqual(['c-mephiston'])
  })

  it('needs every word to match, across name, brand and range', () => {
    expect(ids('black tamiya')).toEqual(['t-xf-1'])
    expect(ids('black warpaints')).toEqual(['a-black'])
    expect(ids('black citadel')).toEqual(['c-abaddon'])
  })

  it('ranks a name that starts with the query above one that only contains it', () => {
    const list = [paint('x-contains', 'Dark Black'), paint('x-starts', 'Black Templar')]
    expect(search(list, 'black').map((s) => (s.kind === 'paint' ? s.paint.id : ''))).toEqual(['x-starts', 'x-contains'])
  })

  it('treats a hex query as a colour and lists the nearest paints', () => {
    const r = ids('#9a1115')
    expect(r[0]).toBe('colour:#9A1115')
    expect(r[1]).toBe('c-mephiston')
  })

  it('finds a brand by its other names', () => {
    expect(ids('black games workshop')).toEqual(['c-abaddon'])
    expect(ids('warhammer red')).toEqual(['c-mephiston'])
    expect(ids('the army painter')).toEqual(['a-black'])
  })

  it('caps the number of results', () => {
    expect(search(paints, 'a', 2)).toHaveLength(2)
  })
})

describe('asHexQuery', () => {
  it('accepts # forms and bare six digit hex', () => {
    expect(asHexQuery('#abc')).toBe('#AABBCC')
    expect(asHexQuery('A32F26')).toBe('#A32F26')
  })

  it('treats short words that look like hex as text', () => {
    expect(asHexQuery('add')).toBeNull()
    expect(asHexQuery('bad')).toBeNull()
    expect(asHexQuery('Abaddon')).toBeNull()
  })
})

describe('pickRandom', () => {
  it('picks the requested number without repeats', () => {
    const items = Array.from({ length: 50 }, (_, i) => i)
    const picked = pickRandom(items, 20)
    expect(picked).toHaveLength(20)
    expect(new Set(picked).size).toBe(20)
  })

  it('returns everything when asked for more than there is', () => {
    expect(pickRandom([1, 2, 3], 10).sort()).toEqual([1, 2, 3])
  })

  it('does not change the input', () => {
    const items = [1, 2, 3, 4]
    pickRandom(items, 2)
    expect(items).toEqual([1, 2, 3, 4])
  })

  it('depends on the random source', () => {
    const items = Array.from({ length: 10 }, (_, i) => i)
    expect(pickRandom(items, 3, () => 0)).toEqual([0, 1, 2])
    expect(pickRandom(items, 3, () => 0.999)).toEqual([9, 0, 1])
  })
})

describe('label contrast', () => {
  it('uses white on dark and black on light colours', () => {
    expect(textColourOn('#000000')).toBe('#FFFFFF')
    expect(textColourOn('#FFFFFF')).toBe('#000000')
    expect(textColourOn('#FFE600')).toBe('#000000')
    expect(textColourOn('#09347B')).toBe('#FFFFFF')
  })

  it('always gives at least 4.5:1 for every grey', () => {
    for (let v = 0; v <= 255; v += 5) {
      const hex = '#' + v.toString(16).padStart(2, '0').repeat(3)
      expect(contrastRatio(hex, textColourOn(hex))).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('closenessLabel', () => {
  it('uses the match thresholds', () => {
    expect(closenessLabel(0)).toBe('Exact match')
    expect(closenessLabel(2)).toBe('Exact match')
    expect(closenessLabel(3.5)).toBe('Very close')
    expect(closenessLabel(7.9)).toBe('Close')
  })
})

describe('search edges', () => {
  it('limits a hex query to the colour plus limit - 1 nearest paints, nearest first', () => {
    const r = search(paints, '#9a1115', 3)
    expect(r).toHaveLength(3)
    expect(r[0]).toEqual({ kind: 'colour', hex: '#9A1115' })
    expect(r[1]).toMatchObject({ kind: 'paint', paint: { id: 'c-mephiston' }, distance: 0 })
  })

  it('cuts a long query to 100 characters', () => {
    const long = [paint('long', 'a'.repeat(100))]
    expect(search(long, 'a'.repeat(100) + 'b').map((s) => (s.kind === 'paint' ? s.paint.id : ''))).toEqual(['long'])
    expect(search(long, '   ' + 'a'.repeat(100) + '   ')).toHaveLength(1)
  })

  it('does not match across the gap between fields', () => {
    expect(ids('blackcitadel')).toEqual([])
    expect(ids('tamiyaxf')).toEqual([])
  })

  it('matches words that are not substrings of the query as a whole', () => {
    expect(ids('bcal')).toEqual([])
    expect(ids('citadel   black')).toEqual(['c-abaddon'])
    expect(ids('zzzz')).toEqual([])
  })

  it('finds names with accents and ignores them in the query', () => {
    const list = [paint('eire', 'Éire Green')]
    expect(search(list, 'eire').map((s) => (s.kind === 'paint' ? s.paint.id : ''))).toEqual(['eire'])
    expect(search(list, 'ÉIRE')).toHaveLength(1)
  })

  it('searches a query that folds to nothing', () => {
    expect(search(paints, '\u0300')).toHaveLength(paints.length)
  })

  it('ranks by code, then name start, then code start, then name part, then other fields', () => {
    const list = [
      paint('f-other', 'Aaa', { range: 'Black Range' }),
      paint('e-name-part', 'Dark Black', { code: 'ZZ1' }),
      paint('d-code-start', 'Zzz', { code: 'black9' }),
      paint('c-name-start', 'Black Templar'),
      paint('b-exact-name', 'Black'),
      paint('a-code', 'Qqq', { code: 'BLACK' }),
    ]
    expect(search(list, 'black').map((s) => (s.kind === 'paint' ? s.paint.id : ''))).toEqual([
      'a-code',
      'b-exact-name',
      'c-name-start',
      'd-code-start',
      'e-name-part',
      'f-other',
    ])
  })

  it('does not score a paint without a code by its code', () => {
    const list = [paint('has-code', 'Qux', { code: 'sample-1' }), paint('no-code', 'Blue Sample')]
    expect(search(list, 'sample').map((s) => (s.kind === 'paint' ? s.paint.id : ''))).toEqual(['has-code', 'no-code'])
  })
})

describe('asHexQuery edges', () => {
  it('trims the query and needs exactly six hex digits without a #', () => {
    expect(asHexQuery('  #abc  ')).toBe('#AABBCC')
    expect(asHexQuery('  A32F26  ')).toBe('#A32F26')
    expect(asHexQuery('A32F260')).toBeNull()
    expect(asHexQuery('xA32F26')).toBeNull()
  })
})

describe('closenessLabel edges', () => {
  it('changes label just above each threshold', () => {
    expect(closenessLabel(2.01)).toBe('Very close')
    expect(closenessLabel(4)).toBe('Very close')
    expect(closenessLabel(4.01)).toBe('Close')
    expect(closenessLabel(8)).toBe('Close')
    expect(closenessLabel(8.01)).toBe('Not close')
  })
})
describe('search ties', () => {
  it('orders paints with the same score and name by brand name', () => {
    const list = [
      paint('z', 'Black', { brandName: 'Zebra' }),
      paint('a', 'Black', { brandName: 'Alpha' }),
    ]
    expect(search(list, 'black').map((s) => (s.kind === 'paint' ? s.paint.id : ''))).toEqual(['a', 'z'])
  })
})