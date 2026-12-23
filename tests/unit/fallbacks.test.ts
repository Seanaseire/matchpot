import { describe, expect, it } from 'vitest'

import { findFallbacks, withLab } from '@/lib/colour/match'
import { closenessLabel } from '@/lib/search'

const p = (id: string, brand: string, hex: string, type: string, finish: string | null = null) =>
  withLab({ id, brand, range: null, name: id, code: null, hex, type, finish })

describe('findFallbacks', () => {
  const speedpaint = p('moody-mauve', 'army-painter', '#A14F7D', 'contrast')
  const paints = [
    speedpaint,
    p('same-brand-contrast', 'army-painter', '#A5396D', 'contrast'),
    p('magos-purple', 'citadel', '#7A3F6E', 'contrast'),
    p('far-contrast', 'vallejo', '#2050A0', 'contrast'),
    p('glistening-gums', 'two-thin-coats', '#995779', 'paint', 'matt'),
    p('far-paint', 'vallejo', '#20A050', 'paint', 'matt'),
    p('metallic-pink', 'scale75', '#A14F7D', 'paint', 'metallic'),
  ]

  it('lists the nearest of the same type, however far, from other brands only', () => {
    const { nearest } = findFallbacks(speedpaint, paints)
    expect(nearest.map((m) => m.paint.id)).toEqual(['magos-purple', 'far-contrast'])
    expect(nearest[0]!.distance).toBeGreaterThan(8)
  })

  it('lists the same colour in another type, within the close limit, keeping finish rules', () => {
    const { otherType } = findFallbacks(speedpaint, paints)
    // Not the far paint (too far), not the same brand. The speedpaint's finish is unknown, which
    // never counts as a mismatch, so the metallic is in.
    expect(otherType.map((m) => m.paint.id)).toEqual(['metallic-pink', 'glistening-gums'])
    // A matt wash never gets metallics.
    const wash = p('matt-wash', 'army-painter', '#A14F7D', 'wash', 'matt')
    expect(findFallbacks(wash, paints).otherType.map((m) => m.paint.id)).toEqual(['glistening-gums'])
  })

  it('stops at the limit', () => {
    const many = Array.from({ length: 9 }, (_, i) => p(`c${i}`, 'citadel', '#7A3F6E', 'contrast'))
    expect(findFallbacks(speedpaint, many, { limit: 3 }).nearest).toHaveLength(3)
  })
})

describe('closenessLabel', () => {
  it('says "Not close" past the close limit', () => {
    expect(closenessLabel(8)).toBe('Close')
    expect(closenessLabel(9.6)).toBe('Not close')
  })
})
