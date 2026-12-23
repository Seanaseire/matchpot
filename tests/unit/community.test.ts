import { describe, expect, it } from 'vitest'

import { EXPLORE_PAGE_SIZE, projectSlug, reportSchema, slugTag, visibilitySchema } from '@/lib/community'

describe('projectSlug', () => {
  it('turns a name into a short address with a tag', () => {
    expect(projectSlug('Ultramarines 2nd Company', 'x7k2a')).toBe('ultramarines-2nd-company-x7k2a')
    expect(projectSlug('  Orks!! & Gobbos  ', 'aaaaa')).toBe('orks-gobbos-aaaaa')
    expect(projectSlug('Éire Céad', 'bbbbb')).toBe('eire-cead-bbbbb')
  })

  it('falls back when the name has no letters, and caps the length', () => {
    expect(projectSlug('!!!', 'ccccc')).toBe('project-ccccc')
    expect(projectSlug('a'.repeat(100), 'ddddd')).toHaveLength(48 + 6)
  })
})

describe('slugTag', () => {
  it('is five characters from a set without look-alikes', () => {
    const tag = slugTag()
    expect(tag).toMatch(/^[a-km-np-z2-9]{5}$/)
    expect(slugTag(() => 0)).toBe('aaaaa')
  })
})

describe('reportSchema', () => {
  it('trims and limits the reason', () => {
    expect(reportSchema.parse({ slug: 's', reason: '  Rude name  ' }).reason).toBe('Rude name')
    expect(reportSchema.safeParse({ slug: 's', reason: 'no' }).success).toBe(false)
    expect(reportSchema.safeParse({ slug: 's', reason: 'x'.repeat(501) }).success).toBe(false)
  })
})

describe('projectSlug edges', () => {
  it('trims dashes from both ends, once', () => {
    expect(projectSlug('--a--b--', 'eeeee')).toBe('a-b-eeeee')
    expect(projectSlug('Orks!!!', 'eeeee')).toBe('orks-eeeee')
    expect(projectSlug('!!!Orks', 'eeeee')).toBe('orks-eeeee')
  })

  it('does not leave a dash where the cut falls', () => {
    expect(projectSlug('a'.repeat(47) + ' b', 'fffff')).toBe('a'.repeat(47) + '-fffff')
    expect(projectSlug('a'.repeat(48) + ' b', 'fffff')).toBe('a'.repeat(48) + '-fffff')
    expect(projectSlug('a'.repeat(20) + ' b ' + 'c'.repeat(40), 'fffff')).toBe('a'.repeat(20) + '-b-' + 'c'.repeat(25) + '-fffff')
  })
})

describe('slugTag edges', () => {
  it('spreads the random value over the whole set', () => {
    expect(slugTag(() => 0.999)).toBe('99999')
    expect(slugTag(() => 0.5)).toBe('sssss')
  })
})

describe('reportSchema edges', () => {
  const messages = (input: object) => {
    const r = reportSchema.safeParse(input)
    return r.success ? [] : r.error.issues.map((i) => i.message)
  }

  it('says what is wrong with the reason', () => {
    expect(messages({ slug: 's', reason: 'no' })).toEqual(['Say briefly what is wrong.'])
    expect(messages({ slug: 's', reason: '  no  ' })).toEqual(['Say briefly what is wrong.'])
    expect(messages({ slug: 's', reason: 'x'.repeat(501) })).toEqual(['Keep it to 500 characters or fewer.'])
    expect(messages({ slug: 's', reason: 'abc' })).toEqual([])
    expect(messages({ slug: 's', reason: 'x'.repeat(500) })).toEqual([])
  })

  it('limits the slug to 1 to 80 characters', () => {
    expect(reportSchema.safeParse({ slug: '', reason: 'abc' }).success).toBe(false)
    expect(reportSchema.safeParse({ slug: 's'.repeat(80), reason: 'abc' }).success).toBe(true)
    expect(reportSchema.safeParse({ slug: 's'.repeat(81), reason: 'abc' }).success).toBe(false)
  })
})

describe('visibilitySchema', () => {
  const ok = { id: 'p', isPublic: true, showNotes: false }
  it('limits the id to 1 to 40 characters', () => {
    expect(visibilitySchema.safeParse(ok).success).toBe(true)
    expect(visibilitySchema.safeParse({ ...ok, id: '' }).success).toBe(false)
    expect(visibilitySchema.safeParse({ ...ok, id: 'i'.repeat(40) }).success).toBe(true)
    expect(visibilitySchema.safeParse({ ...ok, id: 'i'.repeat(41) }).success).toBe(false)
  })

  it('needs both flags as booleans', () => {
    expect(visibilitySchema.safeParse({ id: 'p', isPublic: true }).success).toBe(false)
    expect(visibilitySchema.safeParse({ id: 'p', showNotes: true }).success).toBe(false)
  })
})

describe('explore page size', () => {
  it('is 24', () => {
    expect(EXPLORE_PAGE_SIZE).toBe(24)
  })
})