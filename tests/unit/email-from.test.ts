import { describe, expect, it } from 'vitest'

import { parseEmailFrom } from '@/lib/email-from'

describe('parseEmailFrom', () => {
  it('accepts a plain address and a named address', () => {
    expect(parseEmailFrom('noreply@example.com')).toEqual({ ok: true, value: 'noreply@example.com' })
    expect(parseEmailFrom('Example App <noreply@example.com>')).toEqual({
      ok: true,
      value: 'Example App <noreply@example.com>',
    })
  })

  it('removes wrapping quotes pasted from .env.example', () => {
    expect(parseEmailFrom('"Example App <noreply@example.com>"')).toEqual({
      ok: true,
      value: 'Example App <noreply@example.com>',
    })
    expect(parseEmailFrom("'noreply@example.com'")).toEqual({ ok: true, value: 'noreply@example.com' })
    expect(parseEmailFrom('\u201CExample App <noreply@example.com>\u201D')).toEqual({
      ok: true,
      value: 'Example App <noreply@example.com>',
    })
  })

  it('trims spaces and line breaks', () => {
    expect(parseEmailFrom('  Example App   <noreply@example.com>\n')).toEqual({
      ok: true,
      value: 'Example App <noreply@example.com>',
    })
  })

  it('refuses a missing or empty value', () => {
    expect(parseEmailFrom(undefined).ok).toBe(false)
    expect(parseEmailFrom('').ok).toBe(false)
    expect(parseEmailFrom('""').ok).toBe(false)
  })

  it('refuses addresses Resend would reject', () => {
    for (const bad of [
      'Example App <noreply@localhost>',
      'Example App',
      'Example App <noreply@example.com',
      'Example App <no reply@example.com>',
      'noreply@',
      '<>',
    ]) {
      expect(parseEmailFrom(bad), bad).toMatchObject({ ok: false })
    }
  })

  it('names the bad value in the error', () => {
    const result = parseEmailFrom('Example App <noreply@localhost>')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('noreply@localhost')
  })

  it('gives the not-set error for a missing, blank or empty-quoted value', () => {
    const notSet = { ok: false, error: 'EMAIL_FROM is not set.' }
    expect(parseEmailFrom(undefined)).toEqual(notSet)
    expect(parseEmailFrom('')).toEqual(notSet)
    expect(parseEmailFrom('   ')).toEqual(notSet)
    expect(parseEmailFrom('""')).toEqual(notSet)
    expect(parseEmailFrom("'  '")).toEqual(notSet)
  })

  it('removes quotes only when they come as a pair', () => {
    for (const bad of ['"', '"noreply@example.com', 'noreply@example.com"']) {
      expect(parseEmailFrom(bad), bad).toEqual({
        ok: false,
        error: `EMAIL_FROM must look like "email@example.com" or "Name <email@example.com>", without quotes. Got: ${JSON.stringify(bad)}`,
      })
    }
  })

  it('trims spaces inside the quotes, and removes the curly single quotes', () => {
    expect(parseEmailFrom('"  noreply@example.com  "')).toEqual({ ok: true, value: 'noreply@example.com' })
    expect(parseEmailFrom('\u2018 Example App <noreply@example.com> \u2019')).toEqual({ ok: true, value: 'Example App <noreply@example.com>' })
  })

  it('refuses text before or after the name and address', () => {
    expect(parseEmailFrom('a>b Example App <noreply@example.com>').ok).toBe(false)
    expect(parseEmailFrom('Example App <noreply@example.com> extra').ok).toBe(false)
  })

  it('removes a single pair of quotes only', () => {
    expect(parseEmailFrom('""noreply@example.com""').ok).toBe(false)
  })
})
