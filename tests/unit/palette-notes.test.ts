import { describe, expect, it } from 'vitest'

import { readNotes, withNote } from '@/lib/palette-notes'
import { NOTE_MAX, setNoteSchema } from '@/lib/validations/palette'

describe('readNotes', () => {
  it('keeps string notes for paints in the palette only', () => {
    const stored = { a: 'Base coat', b: 'Highlight', gone: 'Old', c: 3, d: '  ' }
    expect(readNotes(stored, ['a', 'b', 'c', 'd'])).toEqual({ a: 'Base coat', b: 'Highlight' })
  })

  it('treats bad JSON as no notes', () => {
    expect(readNotes(null, ['a'])).toEqual({})
    expect(readNotes(['a'], ['a'])).toEqual({})
    expect(readNotes('a', ['a'])).toEqual({})
    expect(readNotes(5, ['a'])).toEqual({})
    expect(readNotes(true, ['a'])).toEqual({})
    // A string has indexed characters and a length, which must not be read as notes.
    expect(readNotes('abc', ['0', '1'])).toEqual({})
  })
})

describe('withNote', () => {
  it('sets, changes and removes a note without touching the original', () => {
    const notes = { a: 'One' }
    expect(withNote(notes, 'b', 'Two')).toEqual({ a: 'One', b: 'Two' })
    expect(withNote(notes, 'a', 'Changed')).toEqual({ a: 'Changed' })
    expect(withNote(notes, 'a', '')).toEqual({})
    expect(notes).toEqual({ a: 'One' })
  })
})

describe('note rule', () => {
  const base = { paletteId: 'p1', paintId: 'citadel-mephiston-red' }
  it('trims, allows empty (delete) and caps at the limit', () => {
    expect(setNoteSchema.parse({ ...base, note: '  hi  ' }).note).toBe('hi')
    expect(setNoteSchema.safeParse({ ...base, note: '' }).success).toBe(true)
    expect(setNoteSchema.safeParse({ ...base, note: 'x'.repeat(NOTE_MAX) }).success).toBe(true)
    expect(setNoteSchema.safeParse({ ...base, note: 'x'.repeat(NOTE_MAX + 1) }).success).toBe(false)
    expect(NOTE_MAX).toBe(250)
  })
})
