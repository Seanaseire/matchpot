import { describe, expect, it } from 'vitest'

import { availableKinds, MATCH_KIND_LABELS, matchesKind, parseKind } from '@/lib/match-kind'
import { matchesHref } from '@/lib/match-url'

const paint = { type: 'paint', finish: 'matt' }
const metal = { type: 'paint', finish: 'metallic' }
const wash = { type: 'wash', finish: null }

describe('availableKinds', () => {
  it('offers a pair only when the list has both kinds', () => {
    expect(availableKinds([paint, metal, wash])).toEqual(['metallic', 'no-metallic', 'wash', 'no-wash'])
    expect(availableKinds([paint, wash])).toEqual(['wash', 'no-wash'])
    expect(availableKinds([paint, paint])).toEqual([])
    // All metallic: filtering would change nothing.
    expect(availableKinds([metal, metal])).toEqual([])
    expect(availableKinds([])).toEqual([])
  })
})

describe('matchesKind', () => {
  it('keeps or drops metallics and washes', () => {
    expect([paint, metal, wash].filter((p) => matchesKind(p, 'metallic'))).toEqual([metal])
    expect([paint, metal, wash].filter((p) => matchesKind(p, 'no-metallic'))).toEqual([paint, wash])
    expect([paint, metal, wash].filter((p) => matchesKind(p, 'wash'))).toEqual([wash])
    expect([paint, metal, wash].filter((p) => matchesKind(p, 'no-wash'))).toEqual([paint, metal])
  })
})

describe('parseKind', () => {
  it('accepts only an offered kind', () => {
    expect(parseKind('no-wash', ['wash', 'no-wash'])).toBe('no-wash')
    expect(parseKind('metallic', ['wash', 'no-wash'])).toBeNull()
    expect(parseKind('nonsense', ['wash', 'no-wash'])).toBeNull()
    expect(parseKind(['wash', 'wash'], ['wash', 'no-wash'])).toBeNull()
    expect(parseKind(undefined, ['wash'])).toBeNull()
  })
})

describe('matchesHref', () => {
  it('keeps every filter in the URL', () => {
    expect(matchesHref('/colour/123456', {})).toBe('/colour/123456')
    expect(matchesHref('/paints/x', { brand: 'citadel', kind: 'no-wash', own: true })).toBe('/paints/x?brand=citadel&kind=no-wash&own=1')
    expect(matchesHref('/paints/x', { kind: 'metallic' })).toBe('/paints/x?kind=metallic')
  })
})

describe('kind labels', () => {
  it('names every kind in plain words', () => {
    expect(MATCH_KIND_LABELS).toEqual({
      metallic: 'Only metallics',
      'no-metallic': 'No metallics',
      wash: 'Only washes',
      'no-wash': 'No washes',
    })
  })
})

describe('availableKinds edges', () => {
  it('offers nothing when every paint is a wash, and washes alone when some are', () => {
    expect(availableKinds([wash, wash])).toEqual([])
    expect(availableKinds([wash, paint])).toEqual(['wash', 'no-wash'])
    expect(availableKinds([metal, paint])).toEqual(['metallic', 'no-metallic'])
  })
})