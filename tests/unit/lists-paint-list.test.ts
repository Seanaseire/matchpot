import { describe, expect, it } from 'vitest'

import { editDistance, PAINT_LIST_HEADER, PAINT_LIST_TEMPLATE, parseCsv, parsePaintList, resolvePaintList, similarity, writePaintList, type ListBrand, type ListPaint } from '@/lib/paint-list'

/** Brand, name, code and range of every row read, or the error. */
const read = (text: string) => {
  const r = parsePaintList(text)
  return r.ok ? r.rows.map((x) => [x.brand, x.name, x.code, x.range]) : r.error
}

const permutations = <T>(items: T[]): T[][] =>
  items.length <= 1 ? [items] : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]))

describe('the import format', () => {
  it('has the documented header and template', () => {
    expect(PAINT_LIST_HEADER).toBe('brand,name,code,range')
    expect(PAINT_LIST_TEMPLATE).toBe('brand,name,code,range\nCitadel,Macragge Blue,,Base\nVallejo,Flat Red,70.957,Model Color\nTamiya,Flat Black,XF-1,\n')
  })
})

describe('writePaintList fields', () => {
  it('quotes commas, quotes and line breaks, and defuses every spreadsheet formula prefix', () => {
    const csv = writePaintList([
      { brandName: 'A', name: 'a=b', code: 'x@y', range: 'p+q' },
      { brandName: 'B', name: '\tx', code: '\ry', range: null },
      { brandName: 'C', name: 'line\nbreak', code: 'say "hi"', range: 'a,b' },
      { brandName: 'D', name: 'two\rlines', code: '=SUM(A1)', range: '@home' },
      { brandName: 'E', name: '+SUM(A1)', code: '-2+3', range: ' =cmd' },
      { brandName: 'F', name: '\nstart', code: null, range: null },
    ])
    expect(csv).toBe(
      [
        '\uFEFFbrand,name,code,range',
        'A,a=b,x@y,p+q',
        `B,'\tx,"'\ry",`,
        'C,"line\nbreak","say ""hi""","a,b"',
        `D,"two\rlines",'=SUM(A1),'@home`,
        `E,'+SUM(A1),'-2+3,' =cmd`,
        `F,"'\nstart",,`,
        '',
      ].join('\r\n'),
    )
  })

  it('sorts by brand, then range (none first), then name, whatever the input order', () => {
    const list = [
      { brandName: 'Citadel', name: 'B', code: null, range: null },
      { brandName: 'Citadel', name: 'A', code: null, range: null },
      { brandName: 'Citadel', name: 'Z', code: null, range: 'Base' },
      { brandName: 'Citadel', name: 'M', code: null, range: 'Shade' },
    ]
    const expected = ['Citadel,A,,', 'Citadel,B,,', 'Citadel,Z,,Base', 'Citadel,M,,Shade']
    for (const order of permutations(list)) {
      expect(writePaintList(order).slice(1).split('\r\n').slice(1, 5)).toEqual(expected)
    }
  })
})

describe('the round trip', () => {
  it('reads back exactly what was written, for awkward fields', () => {
    const paints = [
      { brandName: 'Citadel', name: 'Nuln Oil', code: null, range: 'Shade' },
      { brandName: 'Odd, Brand', name: 'Say "hi"', code: '1,2', range: 'Two\nlines' },
      { brandName: 'Odd, Brand', name: 'Carriage\r\nReturn', code: '""', range: null },
      { brandName: 'Quote "inside"', name: 'a"b', code: 'x', range: '"' },
      { brandName: 'Vallejo', name: 'Flat Red', code: '70.957', range: 'Model Color' },
    ]
    const parsed = parsePaintList(writePaintList(paints))
    expect(parsed.ok && parsed.rows.map((r) => ({ brandName: r.brand, name: r.name, code: r.code || null, range: r.range || null }))).toEqual(
      [...paints].sort((a, b) => a.brandName.localeCompare(b.brandName) || (a.range ?? '').localeCompare(b.range ?? '') || a.name.localeCompare(b.name)),
    )
  })

  it('numbers the lines of what it reads after a field with line breaks', () => {
    const parsed = parsePaintList(writePaintList([{ brandName: 'A', name: 'x\ny', code: null, range: null }, { brandName: 'B', name: 'z', code: null, range: null }]))
    expect(parsed.ok && parsed.rows.map((r) => r.line)).toEqual([2, 4])
  })
})

describe('parseCsv', () => {
  it('keeps a quote in the middle of a field', () => {
    expect(parseCsv('a"b,c')).toEqual([{ line: 1, cells: ['a"b', 'c'] }])
  })

  it('starts a quoted field after spaces', () => {
    expect(parseCsv(' "a,b",c')).toEqual([{ line: 1, cells: ['a,b', 'c'] }])
  })

  it('keeps blank lines as records, so line numbers stay right', () => {
    expect(parseCsv('a\n\nb')).toEqual([
      { line: 1, cells: ['a'] },
      { line: 2, cells: [''] },
      { line: 3, cells: ['b'] },
    ])
    expect(parseCsv('a\r\rb')).toEqual([
      { line: 1, cells: ['a'] },
      { line: 2, cells: [''] },
      { line: 3, cells: ['b'] },
    ])
  })

  it('takes a lone CR and a CR LF each as one line ending', () => {
    expect(parseCsv('a\rb\rc')).toEqual([
      { line: 1, cells: ['a'] },
      { line: 2, cells: ['b'] },
      { line: 3, cells: ['c'] },
    ])
    expect(parseCsv('a\r\nb\r\n')).toEqual([
      { line: 1, cells: ['a'] },
      { line: 2, cells: ['b'] },
    ])
  })

  it('keeps the last record, with or without a line ending', () => {
    expect(parseCsv('')).toEqual([])
    expect(parseCsv('a')).toEqual([{ line: 1, cells: ['a'] }])
    expect(parseCsv('a,')).toEqual([{ line: 1, cells: ['a', ''] }])
    expect(parseCsv('x\na,b')).toEqual([
      { line: 1, cells: ['x'] },
      { line: 2, cells: ['a', 'b'] },
    ])
  })
})

describe('parsePaintList details', () => {
  it('accepts text of exactly the largest size, and refuses one more', () => {
    expect(parsePaintList('x'.repeat(400_000))).toEqual({ ok: false, error: 'No paints found. Each line needs at least a brand and a name.' })
    expect(parsePaintList('x'.repeat(400_001))).toEqual({ ok: false, error: 'That file is too large. Split it into smaller lists.' })
  })

  it('accepts exactly the most paints, and refuses one more', () => {
    const list = (n: number) => ['brand,name', ...Array.from({ length: n }, (_, i) => `Citadel,Paint ${i}`)].join('\n')
    const ok = parsePaintList(list(3000))
    expect(ok.ok && ok.rows.length).toBe(3000)
    expect(parsePaintList(list(3001))).toEqual({ ok: false, error: 'A list can have at most 3000 paints.' })
  })

  it('drops a byte order mark at the start only', () => {
    expect(read('\uFEFFbrand,name\nA\uFEFFB,x')).toEqual([['A\uFEFFB', 'x', '', '']])
    expect(read('brand,name\nA\uFEFFB,x')).toEqual([['A\uFEFFB', 'x', '', '']])
  })

  it('removes a code fence only when it is alone on its line', () => {
    expect(read('brand,name,code\nCitadel,Blue,```')).toEqual([['Citadel', 'Blue', '```', '']])
    expect(read('brand,name\n```Citadel,Blue')).toEqual([['```Citadel', 'Blue', '', '']])
    expect(read('  ```csv\nbrand,name\nCitadel,Blue\n  ```  \n')).toEqual([['Citadel', 'Blue', '', '']])
    expect(read('```csv  \nbrand,name\nCitadel,Blue')).toEqual([['Citadel', 'Blue', '', '']])
    expect(read('```\nbrand,name\nCitadel,Blue\n```')).toEqual([['Citadel', 'Blue', '', '']])
  })

  it('skips lines holding only spaces, including before the header', () => {
    const r = parsePaintList('   \n , \nbrand,name\nCitadel,Blue')
    expect(r).toEqual({ ok: true, rows: [{ line: 4, brand: 'Citadel', name: 'Blue', code: '', range: '' }] })
  })

  it('trims the header and every field', () => {
    expect(read(' Brand , NAME , Code , RANGE \n Citadel , Blue , 70.957 , Base ')).toEqual([['Citadel', 'Blue', '70.957', 'Base']])
  })

  it('needs both brand and name in the first line to take it as a header', () => {
    expect(read('brand,foo\nCitadel,Blue')).toEqual([
      ['brand', 'foo', '', ''],
      ['Citadel', 'Blue', '', ''],
    ])
    expect(read('name,foo\nCitadel,Blue')).toEqual([
      ['name', 'foo', '', ''],
      ['Citadel', 'Blue', '', ''],
    ])
  })

  it('skips a line without a name, and says so when none is left', () => {
    const r = parsePaintList('brand,name\nCitadel,\nCitadel,Blue')
    expect(r).toEqual({ ok: true, rows: [{ line: 3, brand: 'Citadel', name: 'Blue', code: '', range: '' }] })
    expect(parsePaintList('brand,name\nCitadel,\n,Blue')).toEqual({ ok: false, error: 'No paints found. Each line needs at least a brand and a name.' })
  })

  it('reads a header that has no code or range column', () => {
    expect(parsePaintList('name,brand\nBlue,Citadel')).toEqual({ ok: true, rows: [{ line: 2, brand: 'Citadel', name: 'Blue', code: '', range: '' }] })
  })
})

describe('editDistance and similarity, exactly', () => {
  it('counts edits', () => {
    expect(editDistance('', '')).toBe(0)
    expect(editDistance('abc', '')).toBe(3)
    expect(editDistance('', 'abc')).toBe(3)
    expect(editDistance('abc', 'abc')).toBe(0)
    expect(editDistance('a', 'b')).toBe(1)
    expect(editDistance('ab', 'ba')).toBe(1)
  })

  it('counts a swap only when the neighbours really are swapped', () => {
    // The second letter of one is the first of the other, but not the other way round.
    expect(editDistance('ab', 'bc')).toBe(2)
    expect(editDistance('ba', 'cb')).toBe(2)
  })

  it('scores a contained name 0.85 only from 5 letters, whichever way round', () => {
    expect(similarity('', '')).toBe(1)
    expect(similarity('abcde', 'abcdefghij')).toBe(0.85)
    expect(similarity('abcdefghij', 'abcde')).toBe(0.85)
    expect(similarity('abcd', 'abcdefghij')).toBeCloseTo(0.4, 10)
    expect(similarity('abcdefghij', 'abcd')).toBeCloseTo(0.4, 10)
  })
})

describe('resolvePaintList details', () => {
  const run = (text: string, paints: ListPaint[], brands: ListBrand[]) => {
    const parsed = parsePaintList(text)
    if (!parsed.ok) throw new Error(parsed.error)
    return resolvePaintList(parsed.rows, paints, brands)
  }
  const paint = (id: string, brand: string, name: string, code: string | null = null, range: string | null = null): ListPaint => ({ id, brand, name, code, range })
  const brand = (id: string, name: string, aliases: string[] = []): ListBrand => ({ id, name, aliases })
  const brands = [brand('citadel', 'Citadel', ['Games Workshop', 'GW']), brand('vallejo', 'Vallejo'), brand('tamiya', 'Tamiya')]
  const paints = [
    paint('citadel-macragge-blue-spray', 'citadel', 'Macragge Blue', null, 'Spray'),
    paint('citadel-macragge-blue-base', 'citadel', 'Macragge Blue', null, 'Base'),
    paint('vallejo-70-957', 'vallejo', 'Flat Red', '70.957', 'Model Color'),
    paint('tamiya-xf-1', 'tamiya', 'Flat Black', 'XF-1', 'Acrylics'),
  ]

  it('reads & as and', () => {
    const [r] = run('brand,name\nX,Black & White', [paint('bw', 'x', 'Black and White')], [brand('x', 'X')])
    expect(r).toMatchObject({ status: 'found', paintId: 'bw' })
  })

  it('gives a brand name to the first brand that has it', () => {
    const two = [brand('a', 'Games Workshop'), brand('b', 'Other', ['Games Workshop'])]
    const [r] = run('brand,name\nGames Workshop,Red', [paint('pa', 'a', 'Red'), paint('pb', 'b', 'Red')], two)
    expect(r).toMatchObject({ status: 'found', paintId: 'pa' })
  })

  it('takes the closest brand within a typo, wherever it is in the list', () => {
    const [a, b] = run('brand,name\nVallejoo,Flat Red\nTamiyaa,Flat Black', paints, brands)
    expect(a).toMatchObject({ status: 'suggested', paintId: 'vallejo-70-957', likely: true })
    expect(b).toMatchObject({ status: 'suggested', paintId: 'tamiya-xf-1', likely: true })
  })

  it('accepts a brand typo that scores exactly 0.85, and suggests the paint', () => {
    const [r] = run('brand,name,code,range\nThe Citadel,Macragge Blue,,Base', paints, brands)
    expect(r).toMatchObject({ status: 'suggested', paintId: 'citadel-macragge-blue-base', likely: true })
  })

  it('suggests the paint a code names, under a brand typo, whatever the name says', () => {
    const [r] = run('brand,name,code\nVallejoo,Wrong,70.957', paints, brands)
    expect(r).toMatchObject({ status: 'suggested', paintId: 'vallejo-70-957', likely: true })
  })

  it('keeps every paint of a shared code when the name picks none of them', () => {
    const ap = [paint('wp-1', 'ap', 'One', 'WP1405', 'Warpaints'), paint('wp-2', 'ap', 'Two', 'WP1405', 'Warpaints'), paint('wp-3', 'ap', 'Three', 'WP1405', 'Fanatic')]
    const [r] = run('brand,name,code,range\nAP,Nothing Like It,WP1405,Warpaints', ap, [brand('ap', 'AP')])
    expect(r).toMatchObject({ status: 'guessed', paintId: 'wp-1', others: 1 })
  })

  it('ignores a range that matches nothing', () => {
    const [r] = run('brand,name,code,range\nCitadel,Macragge Blue,,Nonexistent', paints, brands)
    expect(r).toMatchObject({ status: 'guessed', paintId: 'citadel-macragge-blue-base', others: 1 })
  })

  it('does not narrow by range when none is given', () => {
    const list = [paint('n1', 'citadel', 'Red', null, null), paint('n2', 'citadel', 'Red', null, 'Base')]
    const [r] = run('brand,name\nCitadel,Red', list, brands)
    expect(r).toMatchObject({ status: 'guessed', paintId: 'n1', others: 1 })
  })

  it('takes a range that is part of the one given as well as one that contains it', () => {
    const list = [paint('s1', 'citadel', 'Red', null, 'Speedpaint'), paint('s2', 'citadel', 'Red', null, 'Base')]
    const [r] = run('brand,name,code,range\nCitadel,Red,,Speedpaint Set', list, brands)
    expect(r).toMatchObject({ status: 'found', paintId: 's1' })
  })

  it('drops the brand from the start of a name when matching close', () => {
    const list = [paint('v-red', 'vallejo', 'Red')]
    const [r] = run('brand,name\nVallejo,Vallejo Red', list, brands)
    expect(r).toMatchObject({ status: 'suggested', paintId: 'v-red', likely: true })
  })

  it('drops only the brand the row is for', () => {
    const [r] = run('brand,name\nVallejo,Citadel Red', [paint('v-red', 'vallejo', 'Red')], brands)
    expect(r).toMatchObject({ status: 'not-found' })
  })

  it('drops a brand name of 2 letters, but not 1', () => {
    const [short] = run('brand,name\nCitadel,GW Red', [paint('c-red', 'citadel', 'Red')], brands)
    expect(short).toMatchObject({ status: 'suggested', paintId: 'c-red', likely: true })
    const [one] = run('brand,name\nX,Xray', [paint('x-ray', 'x', 'Ray')], [brand('x', 'X')])
    expect(one).toMatchObject({ status: 'suggested', paintId: 'x-ray', likely: false })
  })

  it('keeps a name that is only the brand', () => {
    const [r] = run('brand,name\nCitadel,Citadel', [paint('c-s', 'citadel', 'Citadels')], brands)
    expect(r).toMatchObject({ status: 'suggested', paintId: 'c-s', likely: true })
  })

  it('weighs the name score by the brand score', () => {
    const [r] = run('brand,name\nVallejoo,Flat Redd', paints, brands)
    expect(r).toMatchObject({ status: 'suggested', paintId: 'vallejo-70-957', likely: false })
  })

  it('suggests at a score of exactly 0.7, and not below', () => {
    const list = [paint('k-blue', 'k', 'Kantor Blue')]
    const [edge, below] = run('brand,name\nK,Kantor Bxxx\nK,Kantor Bxxxx', list, [brand('k', 'K')])
    expect(edge).toMatchObject({ status: 'suggested', paintId: 'k-blue', likely: false })
    expect(below).toMatchObject({ status: 'not-found' })
  })
})
