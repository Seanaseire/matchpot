import { describe, expect, it } from 'vitest'

import { editDistance, PAINT_LIST_FIELD_MAX, PAINT_LIST_HEADER, PAINT_LIST_TEMPLATE, PaintListTooComplex, paintListInstructions, parseCsv, parsePaintList, resolvePaintList, similarity, writePaintList, type ListBrand, type ListPaint } from '@/lib/paint-list'

const brands: ListBrand[] = [
  { id: 'citadel', name: 'Citadel', aliases: ['Games Workshop', 'GW'] },
  { id: 'vallejo', name: 'Vallejo', aliases: [] },
  { id: 'tamiya', name: 'Tamiya', aliases: [] },
]
const paints: ListPaint[] = [
  { id: 'citadel-macragge-blue', brand: 'citadel', name: 'Macragge Blue', code: null, range: 'Spray' },
  { id: 'citadel-macragge-blue-air', brand: 'citadel', name: 'Macragge Blue', code: null, range: 'Air' },
  { id: 'citadel-macragge-blue-base', brand: 'citadel', name: 'Macragge Blue', code: null, range: 'Base' },
  { id: 'citadel-bugman-glow', brand: 'citadel', name: 'Bugman Glow', code: null, range: 'Base' },
  { id: 'vallejo-70-957', brand: 'vallejo', name: 'Flat Red', code: '70.957', range: 'Model Color' },
  { id: 'tamiya-xf-1', brand: 'tamiya', name: 'Flat Black', code: 'XF-1', range: 'Acrylics Mini Flat' },
  { id: 'tamiya-ts-29', brand: 'tamiya', name: 'Semi Gloss Black', code: 'TS-29', range: 'Tamiya Spray' },
]
const resolve = (text: string) => {
  const parsed = parsePaintList(text)
  if (!parsed.ok) throw new Error(parsed.error)
  return resolvePaintList(parsed.rows, paints, brands)
}

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, commas and line endings', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\nd,,e\n')).toEqual([
      { line: 1, cells: ['a', 'b, c', 'say "hi"'] },
      { line: 2, cells: ['d', '', 'e'] },
    ])
  })
})

describe('parsePaintList', () => {
  it('reads the documented format', () => {
    const r = parsePaintList(PAINT_LIST_TEMPLATE)
    expect(r.ok && r.rows.map((x) => [x.line, x.brand, x.name, x.code, x.range])).toEqual([
      [2, 'Citadel', 'Macragge Blue', '', 'Base'],
      [3, 'Vallejo', 'Flat Red', '70.957', 'Model Color'],
      [4, 'Tamiya', 'Flat Black', 'XF-1', ''],
    ])
  })

  it('forgives column order, case, extra columns, blank lines, a BOM and code fences', () => {
    const r = parsePaintList('\uFEFF```csv\nName,Notes,BRAND\nMacragge Blue,half empty,Citadel\n\n```\n')
    expect(r.ok && r.rows.map((x) => [x.brand, x.name, x.code])).toEqual([['Citadel', 'Macragge Blue', '']])
  })

  it('assumes the documented order without a header', () => {
    const r = parsePaintList('Vallejo,Flat Red,70.957,Model Color')
    expect(r.ok && r.rows[0]!.code).toBe('70.957')
  })

  it('refuses empty lists and lines without a brand and name', () => {
    expect(parsePaintList('')).toEqual({ ok: false, error: 'The list is empty.' })
    expect(parsePaintList(`${PAINT_LIST_HEADER}\n,Flat Red,,\n`).ok).toBe(false)
  })

  it('refuses fields too long for bounded fuzzy matching', () => {
    for (const [field, max] of Object.entries(PAINT_LIST_FIELD_MAX)) {
      const values = { brand: 'Citadel', name: 'Blue', code: '', range: '', [field]: 'x'.repeat(max + 1) }
      expect(parsePaintList(`brand,name,code,range\n${values.brand},${values.name},${values.code},${values.range}`)).toEqual({
        ok: false,
        error: `Line 2: ${field} is too long.`,
      })
    }
  })
})

describe('resolvePaintList', () => {
  it('finds by code first, ignoring punctuation', () => {
    const [r] = resolve('brand,name,code\nVallejo,Wrong Name,70957')
    expect(r).toMatchObject({ status: 'found', paintId: 'vallejo-70-957' })
  })

  it('falls back to the name, and accepts brand aliases and spelling differences', () => {
    const [a, b] = resolve("brand,name\nGames Workshop,Bugman's Glow\nvallejo,flat red")
    expect(a).toMatchObject({ status: 'found', paintId: 'citadel-bugman-glow' })
    expect(b).toMatchObject({ status: 'found', paintId: 'vallejo-70-957' })
  })

  it('uses the range to choose between paints of the same name', () => {
    const [r] = resolve('brand,name,code,range\nCitadel,Macragge Blue,,Air')
    expect(r).toMatchObject({ status: 'found', paintId: 'citadel-macragge-blue-air' })
  })

  it('prefers the same range over one that contains it', () => {
    const ap: ListPaint[] = [
      { id: 'ap-red-set', brand: 'army-painter', name: 'Blood Red', code: null, range: 'Speedpaint Set' },
      { id: 'ap-red-set-2', brand: 'army-painter', name: 'Blood Red', code: null, range: 'Speedpaint Set 2.0' },
      { id: 'ap-wp1405', brand: 'army-painter', name: 'Brainmatter Beige', code: 'WP1405', range: 'Warpaints' },
      { id: 'ap-wp1405-fanatic', brand: 'army-painter', name: 'Brainmatter Beige', code: 'WP1405', range: 'Warpaints Fanatic' },
      { id: 'ap-other-wp1405', brand: 'army-painter', name: 'Another Name', code: 'WP1405', range: 'Warpaints' },
    ]
    const brands: ListBrand[] = [{ id: 'army-painter', name: 'Army Painter', aliases: [] }]
    const rows = parsePaintList('brand,name,code,range\nArmy Painter,Blood Red,,Speedpaint Set\nArmy Painter,Blood Red,,Speedpaint Set 2.0\nArmy Painter,Brainmatter Beige,WP1405,Warpaints\nArmy Painter,Another Name,WP1405,Warpaints')
    expect(rows.ok && resolvePaintList(rows.rows, ap, brands).map((r) => 'paintId' in r && r.paintId)).toEqual(['ap-red-set', 'ap-red-set-2', 'ap-wp1405', 'ap-other-wp1405'])
  })

  it('guesses the pot when the range does not decide, and says so', () => {
    const [r] = resolve('brand,name\nCitadel,Macragge Blue')
    expect(r).toMatchObject({ status: 'guessed', paintId: 'citadel-macragge-blue-base', others: 2 })
  })

  it('explains what it could not find', () => {
    const [a, b] = resolve('brand,name,code\nTwo Thin Coats,Duncan Blue,\nTamiya,Nope,XF-999')
    expect(a).toMatchObject({ status: 'not-found', reason: 'Matchpot does not have the brand "Two Thin Coats".' })
    expect(b).toMatchObject({ status: 'not-found', reason: 'No Tamiya paint with the code XF-999 or the name "Nope".' })
  })

  it('stops an adversarial list at the fuzzy-work budget', () => {
    const hostilePaints: ListPaint[] = Array.from({ length: 100 }, (_, i) => ({
      id: `x-${i}`,
      brand: 'x',
      name: `${'a'.repeat(37)}${String(i).padStart(3, '0')}`,
      code: null,
      range: null,
    }))
    const rows = Array.from({ length: 400 }, (_, i) => ({
      line: i + 1,
      brand: 'x',
      name: `${'b'.repeat(37)}${String(i).padStart(3, '0')}`,
      code: '',
      range: '',
    }))
    expect(() => resolvePaintList(rows, hostilePaints, [{ id: 'x', name: 'X', aliases: [] }])).toThrow(PaintListTooComplex)
  })
})

describe('suggestions', () => {
  it('suggests the paint for a typo, a brand typo, the brand in the name, an extra word, a missing apostrophe', () => {
    const r = resolve(`brand,name,code,range
Citadel,Macragge Bleu,,Base
Citdel,Bugman Glow,,
Citadel,Citadel Bugman Glow,,
Tamiya,Flat Black Paint,,
Citadel,Bugmans Glow,,`)
    expect(r.map((x) => [x.status, 'paintId' in x ? x.paintId : null, x.status === 'suggested' ? x.likely : null])).toEqual([
      ['suggested', 'citadel-macragge-blue-base', true],
      ['suggested', 'citadel-bugman-glow', true],
      ['suggested', 'citadel-bugman-glow', true],
      ['suggested', 'tamiya-xf-1', true],
      ['suggested', 'citadel-bugman-glow', true],
    ])
  })

  it('offers weaker suggestions unticked, and nothing for names far off', () => {
    const [weak, far, short] = resolve('brand,name\nCitadel,Macrage Bl,\nCitadel,Purple Unicorn\nVallejo,Red')
    expect(weak).toMatchObject({ status: 'suggested', likely: false })
    expect(far).toMatchObject({ status: 'not-found' })
    expect(short).toMatchObject({ status: 'not-found' })
  })
})

describe('editDistance and similarity', () => {
  it('counts a swap of neighbours as one edit', () => {
    expect(editDistance('orgyn', 'ogryn')).toBe(1)
    expect(editDistance('kitten', 'sitting')).toBe(3)
    expect(similarity('ogryncamo', 'orgyncamo')).toBeGreaterThanOrEqual(0.85)
    expect(similarity('leadbelchermetal', 'leadbelcher')).toBe(0.85)
    expect(similarity('blue', 'kantorblue')).toBeLessThan(0.7)
  })

  describe('the floor', () => {
    // Edit distance is never below the difference in length, so a big enough length gap puts the
    // score under the floor whatever the characters are, and the edit distance can be skipped.
    const pairs: Array<[string, string]> = [
      ['macraggeblue', 'mephistonred'],
      ['blue', 'kantorblue'],
      ['leadbelchermetal', 'leadbelcher'],
      ['ogryncamo', 'orgyncamo'],
      ['abaddonblack', 'abaddonblack'],
      ['zzqxunmatchable', 'averlandsunset'],
      ['a', 'averlandsunsetandmore'],
      ['', 'abc'],
    ]

    it('gives the exact score whenever the score is at or above it', () => {
      for (const [a, b] of pairs) {
        for (const floor of [0.7, 0.85]) {
          const exact = similarity(a, b)
          const floored = similarity(a, b, floor)
          if (exact >= floor) expect(floored).toBe(exact)
        }
      }
    })

    it('never claims a score at or above the floor that is really below it', () => {
      for (const [a, b] of pairs) {
        for (const floor of [0.7, 0.85]) {
          const exact = similarity(a, b)
          const floored = similarity(a, b, floor)
          if (exact < floor) expect(floored).toBeLessThan(floor)
          // It may underestimate below the floor, but never overestimate.
          expect(floored).toBeLessThanOrEqual(exact)
        }
      }
    })

    it('skips nothing by default', () => {
      for (const [a, b] of pairs) expect(similarity(a, b, 0)).toBe(similarity(a, b))
    })

    it('still spots one name inside another, which the length gap would otherwise rule out', () => {
      // "leadbelcher" inside "leadbelchermetal" is a 5-character gap out of 16, which takes the
      // edit-distance ceiling to 0.69, below a 0.7 floor. Containment has to be checked anyway.
      expect(similarity('leadbelchermetal', 'leadbelcher', 0.7)).toBe(0.85)
    })
  })
})

describe('paintListInstructions', () => {
  it('names the header, the brands and the rules', () => {
    const text = paintListInstructions(['Citadel', 'Vallejo'])
    expect(text).toContain(`The first line is exactly: ${PAINT_LIST_HEADER}`)
    expect(text).toContain('Citadel, Vallejo')
    expect(text).toContain('no code fences')
  })
})

describe('writePaintList', () => {
  const paints = [
    { brandName: 'Vallejo', name: 'Flat Red', code: '70.957', range: 'Model Color' },
    { brandName: 'Citadel', name: 'Nuln Oil', code: null, range: 'Shade' },
    { brandName: 'Citadel', name: 'Abaddon Black', code: null, range: 'Base' },
    { brandName: 'Two Thin Coats', name: 'Blood, "Red"', code: null, range: null },
    { brandName: 'Odd', name: '=1+1', code: '@x', range: null },
  ]

  it('writes the import format, sorted by brand, range and name', () => {
    const csv = writePaintList(paints)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.slice(1).split('\r\n')).toEqual([
      PAINT_LIST_HEADER,
      'Citadel,Abaddon Black,,Base',
      'Citadel,Nuln Oil,,Shade',
      "Odd,'=1+1,'@x,",
      'Two Thin Coats,"Blood, ""Red""",,',
      'Vallejo,Flat Red,70.957,Model Color',
      '',
    ])
  })

  it('reads back as the same paints', () => {
    const parsed = parsePaintList(writePaintList(paints.slice(0, 4)))
    expect(parsed.ok && parsed.rows.map(({ brand, name, code, range }) => [brand, name, code, range])).toEqual([
      ['Citadel', 'Abaddon Black', '', 'Base'],
      ['Citadel', 'Nuln Oil', '', 'Shade'],
      ['Two Thin Coats', 'Blood, "Red"', '', ''],
      ['Vallejo', 'Flat Red', '70.957', 'Model Color'],
    ])
  })
})
describe('edge cases', () => {
  it('writes paints of one brand with no range by name, before ranged ones', () => {
    const csv = writePaintList([
      { brandName: 'Citadel', name: 'Nuln Oil', code: null, range: 'Shade' },
      { brandName: 'Citadel', name: 'B', code: null, range: null },
      { brandName: 'Citadel', name: 'A', code: null, range: null },
    ])
    expect(csv.slice(1).split('\r\n').slice(1, 4)).toEqual(['Citadel,A,,', 'Citadel,B,,', 'Citadel,Nuln Oil,,Shade'])
  })

  it('counts lines inside a quoted field, so later line numbers stay right', () => {
    expect(parseCsv('a,b\n"one\ntwo",x\nc,d').map((r) => [r.line, r.cells])).toEqual([
      [1, ['a', 'b']],
      [2, ['one\ntwo', 'x']],
      [4, ['c', 'd']],
    ])
  })

  it('refuses a file that is too large or has too many paints', () => {
    expect(parsePaintList('x'.repeat(400_001))).toEqual({ ok: false, error: 'That file is too large. Split it into smaller lists.' })
    const many = ['brand,name', ...Array.from({ length: 3001 }, (_, i) => `Citadel,Paint ${i}`)].join('\n')
    expect(parsePaintList(many)).toEqual({ ok: false, error: 'A list can have at most 3000 paints.' })
  })

  it('reads a short line as having empty fields', () => {
    expect(parsePaintList('brand,name,code,range\nCitadel,Macragge Blue')).toEqual({ ok: true, rows: [{ line: 2, brand: 'Citadel', name: 'Macragge Blue', code: '', range: '' }] })
  })

  it('scores nothing against an empty name', () => {
    expect(similarity('abc', '')).toBe(0)
    expect(similarity('', 'abc')).toBe(0)
  })

  it('takes a range that contains the one given, when none is the same', () => {
    const [r] = resolve('brand,name,code,range\nCitadel,Macragge Blue,,Spray can')
    expect(r).toMatchObject({ status: 'found', paintId: 'citadel-macragge-blue' })
  })

  it('guesses between paints with no range', () => {
    const bare: ListPaint[] = [
      { id: 'x-red-1', brand: 'citadel', name: 'Red', code: null, range: null },
      { id: 'x-red-2', brand: 'citadel', name: 'Red', code: null, range: null },
    ]
    const parsed = parsePaintList('brand,name\nCitadel,Red')
    expect(parsed.ok && resolvePaintList(parsed.rows, bare, brands)).toEqual([expect.objectContaining({ status: 'guessed', paintId: 'x-red-1', others: 1 })])
  })

  it('finds nothing for a listed brand with no paints', () => {
    const parsed = parsePaintList('brand,name\nEmpty Brand,Red')
    const withEmpty = [...brands, { id: 'empty', name: 'Empty Brand', aliases: [] }]
    expect(parsed.ok && resolvePaintList(parsed.rows, paints, withEmpty)).toEqual([expect.objectContaining({ status: 'not-found', reason: 'No Empty Brand paint called "Red".' })])
  })
})
