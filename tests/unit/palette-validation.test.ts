import { describe, expect, it } from 'vitest'

import {
  addPaintSchema,
  NAME_MAX,
  paintIdsSchema,
  projectNameSchema,
  SAVED_MAX,
  savePaletteSchema,
} from '@/lib/validations/palette'

describe('names', () => {
  it('trims and collapses spaces', () => {
    expect(projectNameSchema.parse('  Ultra   marines ')).toBe('Ultra marines')
  })

  it('refuses empty and over-long names', () => {
    expect(projectNameSchema.safeParse('   ').success).toBe(false)
    expect(projectNameSchema.safeParse('a'.repeat(NAME_MAX)).success).toBe(true)
    expect(projectNameSchema.safeParse('a'.repeat(NAME_MAX + 1)).success).toBe(false)
  })
})

describe('paint ids', () => {
  it('allows 2 to 10 distinct slugs', () => {
    expect(paintIdsSchema.safeParse(['citadel-mephiston-red', 'vallejo-flat-red']).success).toBe(true)
    expect(paintIdsSchema.safeParse(Array.from({ length: SAVED_MAX }, (_, i) => `p-${i}`)).success).toBe(true)
  })

  it('refuses none, too many, repeats and odd ids', () => {
    expect(paintIdsSchema.safeParse([]).success).toBe(false)
    expect(paintIdsSchema.safeParse(['citadel-mephiston-red']).success).toBe(false)
    expect(paintIdsSchema.safeParse(Array.from({ length: SAVED_MAX + 1 }, (_, i) => `p-${i}`)).success).toBe(false)
    expect(paintIdsSchema.safeParse(['a', 'a']).success).toBe(false)
    expect(paintIdsSchema.safeParse(['Bad Id']).success).toBe(false)
    expect(paintIdsSchema.safeParse(['../x']).success).toBe(false)
  })
})

describe('save palette', () => {
  const base = { name: 'Reds', paintIds: ['a', 'b'], harmony: 'triadic' }

  it('takes an existing project or a new name', () => {
    expect(savePaletteSchema.safeParse({ ...base, to: { projectId: 'abc' } }).success).toBe(true)
    expect(savePaletteSchema.safeParse({ ...base, to: { newProjectName: 'Orks' } }).success).toBe(true)
  })

  it('refuses a blank new project name and an unknown harmony', () => {
    expect(savePaletteSchema.safeParse({ ...base, to: { newProjectName: ' ' } }).success).toBe(false)
    expect(savePaletteSchema.safeParse({ ...base, harmony: 'rainbow', to: { projectId: 'abc' } }).success).toBe(false)
  })

  it('allows no harmony', () => {
    expect(savePaletteSchema.safeParse({ ...base, harmony: null, to: { projectId: 'abc' } }).success).toBe(true)
  })
})

describe('add paint', () => {
  it('goes to a palette, or a new palette in a project', () => {
    expect(addPaintSchema.safeParse({ paintId: 'a', to: { paletteId: 'x' } }).success).toBe(true)
    expect(addPaintSchema.safeParse({ paintId: 'a', to: { name: 'New', in: { projectId: 'p' } } }).success).toBe(true)
    expect(addPaintSchema.safeParse({ paintId: 'a', to: { name: '', in: { projectId: 'p' } } }).success).toBe(false)
  })
})
