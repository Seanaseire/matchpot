import { describe, expect, it } from 'vitest'

import { RESERVED_USERNAMES, setUsernameSchema, USERNAME_MAX, USERNAME_MIN } from '@/lib/validations/user'

const check = (username: string) => setUsernameSchema.safeParse({ username })

describe('username rules', () => {
  it('accepts and lowercases a good name', () => {
    const r = check('  Sean_Paints ')
    expect(r.success && r.data.username).toBe('sean_paints')
  })

  it('needs 3 to 30 characters', () => {
    expect(check('ab').success).toBe(false)
    expect(check('a'.repeat(31)).success).toBe(false)
    expect(check('abc').success).toBe(true)
  })

  it('must start with a letter and use only letters, numbers and underscores', () => {
    expect(check('1sean').success).toBe(false)
    expect(check('_sean').success).toBe(false)
    expect(check('sean-paints').success).toBe(false)
    expect(check('séan').success).toBe(false)
  })

  it('refuses reserved names, whatever the case', () => {
    expect(check('admin').success).toBe(false)
    expect(check('Palette').success).toBe(false)
    expect(check('Matchpot').success).toBe(false)
    expect(RESERVED_USERNAMES.has('login')).toBe(true)
  })

  const NAMES = [
    'api', 'auth', 'login', 'logout', 'signin', 'signout', 'signup', 'welcome', 'settings', 'paints', 'paint',
    'colour', 'color', 'palette', 'palettes', 'projects', 'project', 'collection', 'explore', 'p', 'submit',
    'submissions', 'search', 'new', 'edit', 'u', 'data', 'static', '_next', 'favicon', 'icon', 'admin',
    'administrator', 'moderator', 'mod', 'staff', 'official', 'matchpot', 'support', 'help', 'root', 'system',
    'about', 'contact', 'terms', 'privacy', 'me',
  ]

  it('reserves exactly these names', () => {
    expect([...RESERVED_USERNAMES].sort()).toEqual([...NAMES].sort())
  })

  it.each(NAMES)('says %s is reserved', (name) => {
    const r = check(name)
    expect(r.success).toBe(false)
    expect(!r.success && r.error.issues.map((i) => i.message)).toContain('That name is reserved. Please choose another.')
  })

  it('gives only the reserved message for a reserved name of a valid length', () => {
    const r = check('admin')
    expect(!r.success && r.error.issues.map((i) => i.message)).toEqual(['That name is reserved. Please choose another.'])
  })

  it('accepts a name close to a reserved one', () => {
    expect(check('admins').success).toBe(true)
    expect(check('xme').success).toBe(true)
  })
})

describe('username messages and limits', () => {
  const messages = (username: string) => {
    const r = check(username)
    return r.success ? [] : r.error.issues.map((i) => i.message)
  }

  it('says how short a name is too short', () => {
    expect(messages('ab')).toEqual(['Must be at least 3 characters.'])
    expect(messages('abc')).toEqual([])
  })

  it('says how long a name is too long', () => {
    expect(messages('a'.repeat(31))).toEqual(['Must be at most 30 characters.'])
    expect(messages('a'.repeat(30))).toEqual([])
  })

  it('says what characters are allowed', () => {
    expect(messages('1sean')).toEqual(['Use lowercase letters, numbers and underscores, starting with a letter.'])
    expect(messages('sea n')).toEqual(['Use lowercase letters, numbers and underscores, starting with a letter.'])
  })

  it('accepts digits and underscores after the first letter', () => {
    expect(messages('a_1')).toEqual([])
    expect(messages('z99')).toEqual([])
  })

  it('exports the limits', () => {
    expect([USERNAME_MIN, USERNAME_MAX]).toEqual([3, 30])
  })
})
