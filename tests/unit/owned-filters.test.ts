import { describe, expect, it } from 'vitest'

import { matchesHref } from '@/lib/match-url'
import { paletteHref, parsePaletteQuery } from '@/lib/palette-url'

describe('matchesHref', () => {
  it('combines the brand and owned filters', () => {
    expect(matchesHref('/paints/x', {})).toBe('/paints/x')
    expect(matchesHref('/paints/x', { brand: 'citadel' })).toBe('/paints/x?brand=citadel')
    expect(matchesHref('/paints/x', { own: true })).toBe('/paints/x?own=1')
    expect(matchesHref('/paints/x', { brand: 'army-painter', own: true })).toBe('/paints/x?brand=army-painter&own=1')
  })
})

describe('palette own filter', () => {
  const known = { paint: () => true, brand: () => true }

  it('reads own=1 only', () => {
    expect(parsePaletteQuery({ own: '1' }, known).own).toBe(true)
    expect(parsePaletteQuery({ own: 'yes' }, known).own).toBeUndefined()
    expect(parsePaletteQuery({}, known).own).toBeUndefined()
  })

  it('writes it only when on', () => {
    expect(paletteHref({ own: true })).toBe('/palette?own=1')
    expect(paletteHref({ own: false })).toBe('/palette')
  })
})
