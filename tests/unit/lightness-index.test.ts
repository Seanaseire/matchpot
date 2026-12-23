import { describe, expect, it } from 'vitest'

import { deltaE2000 } from '@/lib/colour/ciede2000'
import { hexToLab, type Lab } from '@/lib/colour/convert'
import { keepNearest } from '@/lib/colour/keep-nearest'
import { lightnessIndex, lightnessRange, lightnessSpan, lowerBound, nearestInIndex, SL_MAX } from '@/lib/colour/lightness-index'
import { findHarmonies } from '@/lib/colour/harmony'
import { DEFAULT_THRESHOLDS, findMatches, withLab, type Paint, type PaintWithLab } from '@/lib/colour/match'
import { seededRandom } from '@/lib/gradient'

const paint = (id: string, brand: string, hex: string, extra: Partial<Paint> = {}) =>
  withLab({ id, brand, range: null, name: id, code: null, hex, finish: null, type: null, ...extra })

/** A spread of paints wide enough that the lightness window really does exclude some of them. */
function sample(count: number, seed = 11): PaintWithLab[] {
  const r = seededRandom(seed)
  return Array.from({ length: count }, (_, i) => {
    const hex = '#' + [0, 1, 2].map(() => Math.floor(r() * 256).toString(16).padStart(2, '0')).join('')
    return paint(`p-${String(i).padStart(4, '0')}`, `brand-${i % 8}`, hex, {
      finish: r() < 0.1 ? 'metallic' : 'matt',
      type: r() < 0.15 ? 'wash' : 'paint',
    })
  })
}

describe('the lightness bound', () => {
  it('is the largest sL can be', () => {
    // sL = 1 + 0.015*(Lbar-50)^2 / sqrt(20 + (Lbar-50)^2), at its largest when Lbar is 0 or 100:
    // 1 + 0.015*2500/sqrt(2520) = 1 + 37.5/50.1996.
    expect(SL_MAX).toBeCloseTo(1.7470178808339962, 12)
  })

  it('never overstates how close two colours can be', () => {
    // The whole optimisation rests on deltaE2000(a, b) >= |a.L - b.L| / SL_MAX. If this ever
    // failed, matching would start dropping real matches.
    const r = seededRandom(5)
    const randomLab = (): Lab => ({ L: r() * 100, a: r() * 256 - 128, b: r() * 256 - 128 })
    for (let i = 0; i < 100_000; i++) {
      const a = randomLab()
      const b = randomLab()
      expect(deltaE2000(a, b)).toBeGreaterThanOrEqual(Math.abs(a.L - b.L) / SL_MAX - 1e-9)
    }
  })

  it('holds for the extremes of lightness, where sL is largest', () => {
    // Black against white is the widest lightness gap there is.
    const black = hexToLab('#000000')
    const white = hexToLab('#FFFFFF')
    expect(deltaE2000(black, white)).toBeGreaterThanOrEqual(Math.abs(black.L - white.L) / SL_MAX)
  })

  it('turns a colour difference into a lightness span', () => {
    expect(lightnessSpan(8)).toBeCloseTo(8 * SL_MAX, 12)
    expect(lightnessSpan(0)).toBe(0)
  })
})

describe('lowerBound', () => {
  const values = Float64Array.from([10, 20, 20, 30])

  it('finds the first position at or above a value', () => {
    expect(lowerBound(values, 5)).toBe(0)
    expect(lowerBound(values, 10)).toBe(0)
    expect(lowerBound(values, 15)).toBe(1)
    expect(lowerBound(values, 20)).toBe(1)
    expect(lowerBound(values, 25)).toBe(3)
  })

  it('gives the length when everything is below', () => {
    expect(lowerBound(values, 31)).toBe(4)
    expect(lowerBound(Float64Array.from([]), 1)).toBe(0)
  })
})

describe('lightnessRange', () => {
  it('keeps a paint sitting exactly on the edge of the window', () => {
    // A paint exactly `span` away can still be exactly at the threshold distance, and findMatches
    // counts a distance equal to the threshold as a match, so the window must include it.
    const paints = [paint('a', 'x', '#000000'), paint('b', 'x', '#ffffff')]
    const index = lightnessIndex(paints)
    const low = index.paints[0]!.lab.L
    const span = index.paints[1]!.lab.L - low
    const { from, to } = lightnessRange(index, low, span)
    expect(index.paints.slice(from, to).map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('narrows to nothing when no paint is near', () => {
    const index = lightnessIndex([paint('a', 'x', '#000000'), paint('b', 'x', '#ffffff')])
    const { from, to } = lightnessRange(index, 50, 0.0001)
    expect(to - from).toBe(0)
  })
})

describe('nearestInIndex matches a plain scan', () => {
  const paints = sample(400)
  const index = lightnessIndex(paints)

  /** What the old code did: look at every paint, first of the equals wins. */
  function scan(target: Lab, allow: (p: PaintWithLab) => boolean) {
    let best: { paint: PaintWithLab; distance: number } | null = null
    for (const p of paints) {
      if (!allow(p)) continue
      const distance = deltaE2000(target, p.lab)
      if (!best || distance < best.distance) best = { paint: p, distance }
    }
    return best
  }

  it('finds the same paint for many targets', () => {
    const r = seededRandom(3)
    for (let i = 0; i < 200; i++) {
      const target: Lab = { L: r() * 100, a: r() * 200 - 100, b: r() * 200 - 100 }
      const walked = nearestInIndex(target, index, () => true)
      const scanned = scan(target, () => true)
      expect(walked?.paint.id).toBe(scanned?.paint.id)
      expect(walked?.distance).toBeCloseTo(scanned!.distance, 12)
    }
  })

  it('respects the filter, and agrees when it rules almost everything out', () => {
    const only = (p: PaintWithLab) => p.brand === 'brand-3'
    const r = seededRandom(8)
    for (let i = 0; i < 50; i++) {
      const target: Lab = { L: r() * 100, a: r() * 200 - 100, b: r() * 200 - 100 }
      expect(nearestInIndex(target, index, only)?.paint.id).toBe(scan(target, only)?.paint.id)
    }
  })

  it('gives null when the filter accepts nothing', () => {
    expect(nearestInIndex({ L: 50, a: 0, b: 0 }, index, () => false)).toBeNull()
  })

  it('gives null for an empty catalogue', () => {
    expect(nearestInIndex({ L: 50, a: 0, b: 0 }, lightnessIndex([]), () => true)).toBeNull()
  })

  it('keeps the first of two equally close paints, whichever order they are in', () => {
    const first = paint('first', 'a', '#ff0000')
    const second = paint('second', 'b', '#ff0000')
    expect(nearestInIndex(hexToLab('#ff0000'), lightnessIndex([first, second]), () => true)?.paint.id).toBe('first')
    expect(nearestInIndex(hexToLab('#ff0000'), lightnessIndex([second, first]), () => true)?.paint.id).toBe('second')
  })
})

describe('the index is worked out once per array', () => {
  it('gives the same object back for the same array', () => {
    const paints = sample(10)
    expect(lightnessIndex(paints)).toBe(lightnessIndex(paints))
  })

  it('works it out again for a different array', () => {
    const paints = sample(10)
    expect(lightnessIndex([...paints])).not.toBe(lightnessIndex(paints))
  })
})

describe('findMatches and findHarmonies are unchanged by the window', () => {
  const paints = sample(600, 21)

  /** findMatches as it was before the lightness window: every paint, every time. */
  function matchesByFullScan(target: PaintWithLab) {
    const { exactMax, closeMax } = DEFAULT_THRESHOLDS
    const exact: Array<{ paint: PaintWithLab; distance: number }> = []
    const close: Array<{ paint: PaintWithLab; distance: number }> = []
    for (const p of paints) {
      if (p.id === target.id || p.brand === target.brand) continue
      const sameType = p.type === null || target.type === null || p.type === target.type
      const sameFinish = p.finish === null || target.finish === null || (p.finish === 'metallic') === (target.finish === 'metallic')
      if (!sameType || !sameFinish) continue
      const distance = deltaE2000(target.lab, p.lab)
      if (distance <= exactMax) exact.push({ paint: p, distance })
      else if (distance <= closeMax) close.push({ paint: p, distance })
    }
    const by = (a: { distance: number; paint: Paint }, b: { distance: number; paint: Paint }) =>
      a.distance - b.distance || a.paint.id.localeCompare(b.paint.id)
    return { exact: exact.sort(by), close: close.sort(by) }
  }

  it('returns the same matches as a full scan, for every paint', () => {
    for (const target of paints) {
      const windowed = findMatches({ lab: target.lab, paint: target }, paints)
      const scanned = matchesByFullScan(target)
      expect(windowed.exact.map((m) => m.paint.id)).toEqual(scanned.exact.map((m) => m.paint.id))
      expect(windowed.close.map((m) => m.paint.id)).toEqual(scanned.close.map((m) => m.paint.id))
    }
  })

  it('still finds harmonies for a colourful paint', () => {
    const red = paint('red', 'z', '#c81e1e', { type: 'paint', finish: 'matt' })
    const harmonies = findHarmonies({ lab: red.lab, paint: red }, [...paints, red])
    expect(harmonies).not.toBeNull()
    expect(harmonies!.map((h) => h.id)).toEqual(['complementary', 'split-complementary', 'analogous', 'triadic', 'square'])
    for (const h of harmonies!) expect(h.picks.length).toBe(h.id === 'complementary' ? 1 : h.id === 'square' ? 3 : 2)
  })
})

describe('keepNearest', () => {
  it('keeps the closest few, closest first', () => {
    const keep = keepNearest<string>(3)
    for (const [item, d] of [['d', 4], ['a', 1], ['c', 3], ['e', 5], ['b', 2]] as Array<[string, number]>) keep.offer(item, d)
    expect(keep.take().map((k) => k.item)).toEqual(['a', 'b', 'c'])
  })

  it('keeps the one offered first when distances are equal, as a stable sort would', () => {
    const keep = keepNearest<string>(2)
    keep.offer('first', 1)
    keep.offer('second', 1)
    keep.offer('third', 1)
    expect(keep.take().map((k) => k.item)).toEqual(['first', 'second'])
  })

  it('holds nothing when asked for nothing', () => {
    const keep = keepNearest<string>(0)
    keep.offer('a', 1)
    expect(keep.take()).toEqual([])
  })

  it('returns fewer than asked for when offered fewer', () => {
    const keep = keepNearest<string>(5)
    keep.offer('a', 2)
    keep.offer('b', 1)
    expect(keep.take().map((k) => k.item)).toEqual(['b', 'a'])
  })

  it('agrees with sorting the whole list', () => {
    const r = seededRandom(13)
    for (let run = 0; run < 100; run++) {
      const items = Array.from({ length: 50 }, (_, i) => ({ id: i, d: Math.floor(r() * 10) }))
      const keep = keepNearest<number>(4)
      for (const { id, d } of items) keep.offer(id, d)
      const sorted = [...items].sort((a, b) => a.d - b.d).slice(0, 4)
      expect(keep.take().map((k) => k.item)).toEqual(sorted.map((s) => s.id))
    }
  })
})
