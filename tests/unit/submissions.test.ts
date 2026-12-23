import { describe, expect, it } from 'vitest'

import { knownBrand, paintIdFor, sameKey, submissionSchema } from '@/lib/submissions'

const base = { brandId: 'citadel', name: ' Kantor  Blue ', code: '', range: 'Base', hex: '02134e', type: 'paint', finish: 'matt', note: '' }

describe('submissionSchema', () => {
  it('tidies the input', () => {
    const s = submissionSchema.parse(base)
    expect(s).toMatchObject({ name: 'Kantor Blue', code: null, range: 'Base', hex: '#02134E', note: null })
  })

  it('needs a name and a real hex', () => {
    expect(submissionSchema.safeParse({ ...base, name: '  ' }).success).toBe(false)
    expect(submissionSchema.safeParse({ ...base, hex: 'blue' }).success).toBe(false)
    expect(submissionSchema.safeParse({ ...base, hex: '#abc' }).success).toBe(true)
  })

  it('only takes known types and finishes, or none', () => {
    expect(submissionSchema.safeParse({ ...base, type: 'varnish' }).success).toBe(false)
    expect(submissionSchema.safeParse({ ...base, type: null, finish: null }).success).toBe(true)
  })

  it('takes a new brand by name when no brand is chosen', () => {
    expect(submissionSchema.parse({ ...base, brandId: '', newBrand: '  Kimera  Kolors ' })).toMatchObject({ brandId: null, newBrand: 'Kimera Kolors' })
    expect(submissionSchema.parse({ ...base, newBrand: 'Ignored' })).toMatchObject({ brandId: 'citadel', newBrand: null })
    expect(submissionSchema.safeParse({ ...base, brandId: '', newBrand: ' ' }).success).toBe(false)
    expect(submissionSchema.safeParse({ ...base, brandId: '', newBrand: '!!!' }).success).toBe(false)
    expect(submissionSchema.safeParse({ ...base, brandId: '' }).success).toBe(false)
  })
})

describe('knownBrand', () => {
  const brands = [
    { id: 'citadel', name: 'Citadel', aliases: ['Games Workshop', 'Citadel Colour'] },
    { id: 'tone-pro', name: 'Warhammer Tone Pro', aliases: ['Tone Pro', 'Games Workshop'] },
    { id: 'army-painter', name: 'The Army Painter', aliases: [] },
  ]
  it('finds a listed brand by name, id or an alias only one brand has', () => {
    expect(knownBrand(brands, 'citadel colour')?.id).toBe('citadel')
    expect(knownBrand(brands, 'tone pro')?.id).toBe('tone-pro')
    expect(knownBrand(brands, 'games-workshop')).toBeUndefined()
    expect(knownBrand(brands, 'the army painter')?.id).toBe('army-painter')
    expect(knownBrand(brands, 'Army Painter')?.id).toBe('army-painter')
    expect(knownBrand(brands, 'Kimera Kolors')).toBeUndefined()
  })
})

describe('paintIdFor', () => {
  it('uses the code, then the range, then a number', () => {
    const taken = new Set<string>()
    const p = { brandId: 'vallejo', code: '70.951', name: 'White', range: 'Model Color' }
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('vallejo-70-951')
    taken.add('vallejo-70-951')
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('vallejo-70-951-model-color')
    taken.add('vallejo-70-951-model-color')
    expect(paintIdFor(p, (id) => taken.has(id))).toBe('vallejo-70-951-2')
  })

  it('falls back to the name without a code', () => {
    expect(paintIdFor({ brandId: 'citadel', code: null, name: 'Kantor Blue', range: null }, () => false)).toBe('citadel-kantor-blue')
  })
})

describe('sameKey', () => {
  it('ignores case and punctuation', () => {
    expect(sameKey('XF-58', 'xf58')).toBe(true)
    expect(sameKey('Kantor Blue', 'kantor  blue')).toBe(true)
    expect(sameKey(null, 'x')).toBe(false)
  })
})
