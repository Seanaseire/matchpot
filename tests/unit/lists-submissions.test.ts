import { describe, expect, it } from 'vitest'

import { idSlug, knownBrand, paintIdFor, sameKey, submissionSchema } from '@/lib/submissions'

const base = { brandId: 'citadel', name: 'Kantor Blue', code: '', range: '', hex: '02134e', type: null, finish: null, note: '' }
const issues = (input: object) => {
  const r = submissionSchema.safeParse({ ...base, ...input })
  return r.success ? null : r.error.issues.map((i) => [i.path, i.message])
}

describe('submissionSchema fields', () => {
  it('leaves the brand to the new brand when none is sent, and trims one that is', () => {
    const noBrand: Partial<typeof base> = { ...base }
    delete noBrand.brandId
    expect(submissionSchema.parse({ ...noBrand, newBrand: 'Kimera' })).toMatchObject({ brandId: null, newBrand: 'Kimera' })
    expect(submissionSchema.parse({ ...base, brandId: '  ', newBrand: 'Kimera' })).toMatchObject({ brandId: null, newBrand: 'Kimera' })
    expect(submissionSchema.parse({ ...base, brandId: ' citadel ' }).brandId).toBe('citadel')
    expect(issues({ brandId: 'a'.repeat(41) })).not.toBeNull()
  })

  it('has no new brand unless one is given', () => {
    expect(submissionSchema.parse(base).newBrand).toBeNull()
    expect(submissionSchema.parse({ ...base, newBrand: ' ' }).newBrand).toBeNull()
  })

  it('limits the new brand to 40 characters, with a message', () => {
    expect(issues({ brandId: '', newBrand: 'a'.repeat(40) })).toBeNull()
    expect(issues({ brandId: '', newBrand: 'a'.repeat(41) })).toEqual([[['newBrand'], 'Keep the brand to 40 characters or fewer.']])
  })

  it('limits the name to 80 characters, and needs one, with messages', () => {
    expect(issues({ name: 'a'.repeat(80) })).toBeNull()
    expect(issues({ name: 'a'.repeat(81) })).toEqual([[['name'], 'Keep the name to 80 characters or fewer.']])
    expect(issues({ name: ' ' })).toEqual([[['name'], 'Give the paint its name.']])
  })

  it('limits the code to 30 and the range to 60 characters, with messages, and empties become null', () => {
    expect(issues({ code: 'a'.repeat(30), range: 'b'.repeat(60) })).toBeNull()
    expect(issues({ code: 'a'.repeat(31) })).toEqual([[['code'], 'Keep the code to 30 characters or fewer.']])
    expect(issues({ range: 'b'.repeat(61) })).toEqual([[['range'], 'Keep the range to 60 characters or fewer.']])
    expect(submissionSchema.parse({ ...base, code: ' ', range: ' ' })).toMatchObject({ code: null, range: null })
    expect(submissionSchema.parse({ ...base, code: ' 70  951 ', range: ' Model  Color ' })).toMatchObject({ code: '70 951', range: 'Model Color' })
  })

  it('limits the note to 500 characters, with a message', () => {
    expect(issues({ note: 'a'.repeat(500) })).toBeNull()
    expect(issues({ note: 'a'.repeat(501) })).toEqual([[['note'], 'Keep the note to 500 characters or fewer.']])
    expect(submissionSchema.parse({ ...base, note: ' Dries  dark ' }).note).toBe('Dries dark')
  })

  it('reads a hex with spaces round it, and says what is wrong with others', () => {
    expect(submissionSchema.parse({ ...base, hex: ' #abc ' }).hex).toBe('#AABBCC')
    expect(issues({ hex: 'blue' })).toEqual([[['hex'], 'Enter the colour as a hex value, for example #960C09.']])
  })

  it('asks for a brand, naming the field, when there is neither a brand nor a new one', () => {
    expect(issues({ brandId: '' })).toEqual([
      [['brandId'], 'Choose a brand, or give the name of a new one.'],
      [['newBrand'], 'The brand name needs letters or numbers.'],
    ])
    expect(issues({ brandId: '', newBrand: '!!!' })).toEqual([[['newBrand'], 'The brand name needs letters or numbers.']])
    expect(issues({ brandId: '', newBrand: 'Kimera' })).toBeNull()
  })
})

describe('idSlug', () => {
  it('makes lower case words joined by single dashes, none at the ends', () => {
    expect(idSlug('Foo  Bar!!')).toBe('foo-bar')
    expect(idSlug('  --Foo__Bar--  ')).toBe('foo-bar')
    expect(idSlug('70.951')).toBe('70-951')
    expect(idSlug('!!!')).toBe('')
  })
})

describe('paintIdFor details', () => {
  it('uses x for the range when there is none, then counts up from 2', () => {
    const taken = new Set<string>()
    const p = { brandId: 'citadel', code: null, name: 'Kantor Blue', range: null }
    taken.add('citadel-kantor-blue')
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('citadel-kantor-blue-x')
    taken.add('citadel-kantor-blue-x')
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('citadel-kantor-blue-2')
    taken.add('citadel-kantor-blue-2')
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('citadel-kantor-blue-3')
    taken.add('citadel-kantor-blue-3')
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('citadel-kantor-blue-4')
  })
})

describe('sameKey details', () => {
  it('does not match names with nothing but punctuation, or a missing side', () => {
    expect(sameKey('!!', '??')).toBe(false)
    expect(sameKey('', '')).toBe(false)
    expect(sameKey('a', null)).toBe(false)
    expect(sameKey('Kantor Blue', 'Kantor Red')).toBe(false)
  })
})

describe('knownBrand details', () => {
  it('matches nothing by alias for a brand without aliases', () => {
    expect(knownBrand([{ id: 'citadel', name: 'Citadel' }], 'No Such Brand')).toBeUndefined()
    expect(knownBrand([{ id: 'citadel', name: 'Citadel', aliases: ['GW'] }], 'gw')?.id).toBe('citadel')
  })
})
