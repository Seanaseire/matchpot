import { describe, expect, it } from 'vitest'

import { paintReportSchema } from '@/lib/paint-report'

const parse = (input: object) => paintReportSchema.safeParse({ paintId: 'citadel-mephiston-red', ...input })

describe('paintReportSchema', () => {
  it('accepts an issue alone, and tidies the optional fields', () => {
    const r = parse({ issue: 'too-dark', suggestedHex: '  ', note: '  ' })
    expect(r.success && r.data).toEqual({ paintId: 'citadel-mephiston-red', issue: 'too-dark', suggestedHex: null, note: null })
  })

  it('normalises a suggested colour and refuses a bad one', () => {
    const good = parse({ issue: 'wrong-colour', suggestedHex: 'a14f7d' })
    expect(good.success && good.data.suggestedHex).toBe('#A14F7D')
    expect(parse({ issue: 'wrong-colour', suggestedHex: 'reddish' }).success).toBe(false)
  })

  it('needs a short note for "something else", and limits notes', () => {
    expect(parse({ issue: 'other' }).success).toBe(false)
    expect(parse({ issue: 'other', note: 'It is a metallic' }).success).toBe(true)
    expect(parse({ issue: 'too-light', note: 'x'.repeat(501) }).success).toBe(false)
  })

  it('refuses unknown issues', () => {
    expect(parse({ issue: 'ugly' }).success).toBe(false)
  })
})

describe('paintReportSchema messages and limits', () => {
  const issues = (input: object) => {
    const r = parse(input)
    return r.success ? [] : r.error.issues.map((i) => ({ message: i.message, path: i.path }))
  }

  it('says what to choose when the issue is missing or unknown', () => {
    expect(issues({ issue: 'ugly' })).toEqual([{ message: 'Choose what looks wrong.', path: ['issue'] }])
    expect(issues({})).toEqual([{ message: 'Choose what looks wrong.', path: ['issue'] }])
  })

  it('accepts every issue', () => {
    for (const issue of ['too-light', 'too-dark', 'wrong-colour']) expect(parse({ issue }).success).toBe(true)
  })

  it('treats a lone # as no suggested colour, with or without spaces', () => {
    for (const suggestedHex of ['#', ' # ', '', undefined]) {
      const r = parse({ issue: 'too-dark', suggestedHex })
      expect(r.success && r.data.suggestedHex).toBeNull()
    }
  })

  it('says how to write a bad suggested colour', () => {
    expect(issues({ issue: 'wrong-colour', suggestedHex: 'reddish' })).toEqual([
      { message: 'Enter the colour as a hex code, for example #960C09.', path: ['suggestedHex'] },
    ])
  })

  it('limits the note to 500 characters and says so', () => {
    expect(parse({ issue: 'too-light', note: 'x'.repeat(500) }).success).toBe(true)
    expect(issues({ issue: 'too-light', note: 'x'.repeat(501) })).toEqual([
      { message: 'Keep the note to 500 characters or fewer.', path: ['note'] },
    ])
  })

  it('needs at least three characters for "something else", after trimming', () => {
    const wanted = [{ message: 'Say briefly what looks wrong.', path: ['note'] }]
    expect(issues({ issue: 'other', note: 'ab' })).toEqual(wanted)
    expect(issues({ issue: 'other', note: '  ab  ' })).toEqual(wanted)
    expect(issues({ issue: 'other' })).toEqual(wanted)
    expect(parse({ issue: 'other', note: 'abc' }).success).toBe(true)
    expect(parse({ issue: 'too-dark', note: 'a' }).success).toBe(true)
  })

  it('limits the paint id', () => {
    expect(parse({ issue: 'too-dark', paintId: '' }).success).toBe(false)
    expect(parse({ issue: 'too-dark', paintId: 'p'.repeat(120) }).success).toBe(true)
    expect(parse({ issue: 'too-dark', paintId: 'p'.repeat(121) }).success).toBe(false)
  })
})