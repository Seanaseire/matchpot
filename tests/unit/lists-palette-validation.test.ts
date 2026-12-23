import { describe, expect, it } from 'vitest'

import {
  descriptionSchema,
  DESCRIPTION_MAX,
  NOTE_MAX,
  paintIdSchema,
  paintIdsSchema,
  paletteNameSchema,
  projectNameSchema,
  setNoteSchema,
} from '@/lib/validations/palette'

const messages = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? null : r.error!.issues.map((i) => i.message))

describe('name messages', () => {
  it('names the thing that needs a name', () => {
    expect(messages(projectNameSchema.safeParse(' '))).toEqual(['Give the project a name.'])
    expect(messages(paletteNameSchema.safeParse(' '))).toEqual(['Give the palette a name.'])
  })

  it('says how long a name can be', () => {
    expect(messages(projectNameSchema.safeParse('a'.repeat(61)))).toEqual(['Keep the name to 60 characters or fewer.'])
    expect(messages(paletteNameSchema.safeParse('a'.repeat(60)))).toBeNull()
  })
})

describe('descriptionSchema', () => {
  const parse = (description: string) => descriptionSchema.parse({ id: 'p1', description }).description

  it('turns every line ending into a line feed', () => {
    expect(parse('a\r\nb\rc\nd')).toBe('a\nb\nc\nd')
  })

  it('trims spaces and tabs at the end of each line, keeps those inside, and trims the whole', () => {
    expect(parse('  a  b \t\n c  \n')).toBe('a  b\n c')
  })

  it('keeps at most two blank lines in a row', () => {
    expect(parse('a\n\n\nb')).toBe('a\n\n\nb')
    expect(parse('a\n\n\n\nb')).toBe('a\n\n\nb')
    expect(parse('a\n\n\n\n\n\n\nb')).toBe('a\n\n\nb')
  })

  it('turns an empty description into null', () => {
    expect(parse(' \r\n ')).toBeNull()
  })

  it('limits the length after tidying, with a message', () => {
    expect(parse('a'.repeat(DESCRIPTION_MAX))).toBe('a'.repeat(DESCRIPTION_MAX))
    expect(parse(`${'a'.repeat(DESCRIPTION_MAX)}  \r\n`)).toBe('a'.repeat(DESCRIPTION_MAX))
    expect(messages(descriptionSchema.safeParse({ id: 'p1', description: 'a'.repeat(DESCRIPTION_MAX + 1) }))).toEqual(['Keep the description to 2000 characters or fewer.'])
  })

  it('needs a project id of 1 to 40 characters', () => {
    expect(descriptionSchema.safeParse({ id: '', description: '' }).success).toBe(false)
    expect(descriptionSchema.safeParse({ id: 'a'.repeat(40), description: '' }).success).toBe(true)
    expect(descriptionSchema.safeParse({ id: 'a'.repeat(41), description: '' }).success).toBe(false)
  })
})

describe('paint id messages and limits', () => {
  it('takes lower case slugs that start with a letter or digit, up to 120 characters', () => {
    expect(paintIdSchema.safeParse('a').success).toBe(true)
    expect(paintIdSchema.safeParse('0-a-b').success).toBe(true)
    expect(paintIdSchema.safeParse('a'.repeat(120)).success).toBe(true)
    expect(paintIdSchema.safeParse('a'.repeat(121)).success).toBe(false)
  })

  it('says Unknown paint for anything else, wherever the odd character is', () => {
    for (const bad of ['', '-a', 'A', 'aB', 'a b', 'a_b', 'a/b', '../x', 'a\n', '\na', 'x!']) {
      expect(messages(paintIdSchema.safeParse(bad))).toEqual(['Unknown paint.'])
    }
  })

  it('says why a list of paints is refused', () => {
    expect(messages(paintIdsSchema.safeParse(['a']))).toEqual(['A palette needs at least 2 colours.'])
    expect(messages(paintIdsSchema.safeParse(Array.from({ length: 11 }, (_, i) => `p-${i}`)))).toEqual(['A palette can hold at most 10 colours.'])
    expect(messages(paintIdsSchema.safeParse(['a', 'b', 'a']))).toEqual(['A colour is in the palette twice.'])
  })
})

describe('setNoteSchema', () => {
  const note = (n: string) => setNoteSchema.safeParse({ paletteId: 'x', paintId: 'a', note: n })

  it('trims the note and limits it to 250 characters, with a message', () => {
    expect(NOTE_MAX).toBe(250)
    expect(note('  hi ')).toMatchObject({ success: true, data: { note: 'hi' } })
    expect(note('a'.repeat(250)).success).toBe(true)
    expect(note(` ${'a'.repeat(250)} `).success).toBe(true)
    expect(messages(note('a'.repeat(251)))).toEqual(['Keep the note to 250 characters or fewer.'])
  })
})