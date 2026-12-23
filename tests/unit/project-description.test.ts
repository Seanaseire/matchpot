import { describe, expect, it } from 'vitest'

import { DESCRIPTION_MAX, descriptionSchema } from '@/lib/validations/palette'

const parse = (description: string) => descriptionSchema.safeParse({ id: 'p1', description })

describe('descriptionSchema', () => {
  it('keeps line breaks, trims the ends and trailing spaces, and caps blank lines', () => {
    const r = parse('  Ultramarines 2nd Company.  \r\n\r\nArmour first, then trim.   \n\n\n\n\n\nBases last.  ')
    expect(r.success && r.data.description).toBe('Ultramarines 2nd Company.\n\nArmour first, then trim.\n\n\nBases last.')
  })

  it('turns an empty description into null, which removes it', () => {
    const r = parse('   \n  ')
    expect(r.success && r.data.description).toBeNull()
  })

  it('refuses one that is too long', () => {
    expect(parse('x'.repeat(DESCRIPTION_MAX)).success).toBe(true)
    expect(parse('x'.repeat(DESCRIPTION_MAX + 1)).success).toBe(false)
  })
})
