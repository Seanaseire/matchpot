import { describe, expect, it } from 'vitest'

import { hexToLab } from '@/lib/colour/convert'
import { arrangeGradient, gradientSettings, PICK_FROM, randomSeed, seededRandom, targetAt } from '@/lib/gradient'

// A pool spread over the whole colour range: 12 hues by 6 lightness steps, plus greys.
function makePool() {
  const pool: Array<{ id: string; hex: string }> = []
  for (let h = 0; h < 12; h++) {
    for (let l = 0; l < 6; l++) {
      const hue = (h / 12) * 360
      const light = 25 + l * 12
      pool.push({ id: `h${h}-l${l}`, hex: hslToHex(hue, 60, light) })
    }
  }
  return pool
}

function hslToHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * c).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase()
}

describe('seededRandom', () => {
  it('gives the same numbers for the same seed', () => {
    const a = seededRandom(42)
    const b = seededRandom(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })

  it('stays between 0 and 1', () => {
    const r = seededRandom(7)
    for (let i = 0; i < 1000; i++) {
      const x = r()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })
})

describe('seededRandom values', () => {
  it('gives the mulberry32 stream for a seed', () => {
    const r = seededRandom(42)
    expect([r(), r(), r()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099])
    const s = seededRandom(123456789)
    expect([s(), s(), s(), s()]).toEqual([0.2577907438389957, 0.9707721115555614, 0.7853280142880976, 0.20616457983851433])
  })

  it('reads a seed above 2^32 as its low 32 bits', () => {
    expect(seededRandom(2 ** 32 + 5)()).toBe(seededRandom(5)())
  })
})

describe('randomSeed', () => {
  it('is a whole number from 0 up to 2^32', () => {
    for (let i = 0; i < 50; i++) {
      const n = randomSeed()
      expect(Number.isInteger(n)).toBe(true)
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(2 ** 32)
    }
  })
})

describe('gradientSettings', () => {
  const settingsFor = (values: number[]) => {
    const queue = [...values]
    return gradientSettings(() => queue.shift()!)
  }

  it('takes the sweep, start, direction and chroma from the random numbers in that order', () => {
    expect(settingsFor([0.25, 0.5, 0.4, 0.6])).toEqual({
      hueStart: 180,
      hueSweep: 165,
      lightTop: 78,
      lightBottom: 28,
      chroma: 49,
    })
  })

  it('runs the hue the other way from 0.5 up', () => {
    expect(settingsFor([0.25, 0.5, 0.5, 0.6]).hueSweep).toBe(-165)
    expect(settingsFor([0.25, 0.5, 0.9, 0.6]).hueSweep).toBe(-165)
    expect(settingsFor([0, 0, 0.49, 0]).hueSweep).toBe(120)
    expect(settingsFor([1, 0, 0.49, 1]).hueSweep).toBe(300)
    expect(settingsFor([1, 1, 0.9, 1])).toMatchObject({ hueStart: 360, hueSweep: -300, chroma: 55 })
  })
})

describe('targetAt', () => {
  const s = { hueStart: 30, hueSweep: 90, lightTop: 80, lightBottom: 20, chroma: 50 }

  it('gives the Lab colour at a position', () => {
    // Hue 30 + 90 * 0.5 + 25 * 0.5 = 87.5 degrees, lightness halfway.
    const mid = targetAt(s, 0.5, 0.5)
    expect(mid.L).toBeCloseTo(50, 10)
    expect(mid.a).toBeCloseTo(50 * Math.cos((87.5 * Math.PI) / 180), 10)
    expect(mid.b).toBeCloseTo(50 * Math.sin((87.5 * Math.PI) / 180), 10)
    // Hue 30 degrees at the top left.
    const tl = targetAt(s, 0, 0)
    expect(tl.L).toBe(80)
    expect(tl.a).toBeCloseTo(50 * Math.cos(Math.PI / 6), 10)
    expect(tl.b).toBeCloseTo(25, 10)
    // Hue 30 + 90 + 25 = 145 degrees at the bottom right.
    const br = targetAt(s, 1, 1)
    expect(br.L).toBe(20)
    expect(br.a).toBeCloseTo(50 * Math.cos((145 * Math.PI) / 180), 10)
    expect(br.b).toBeCloseTo(50 * Math.sin((145 * Math.PI) / 180), 10)
  })

  it('turns the hue back with a negative sweep', () => {
    const t = targetAt({ ...s, hueSweep: -90 }, 1, 0)
    expect(t.a).toBeCloseTo(50 * Math.cos((-60 * Math.PI) / 180), 10)
    expect(t.b).toBeCloseTo(50 * Math.sin((-60 * Math.PI) / 180), 10)
  })
})

describe('targetAt lightness', () => {
  it('runs light at the top to dark at the bottom', () => {
    const s = gradientSettings(seededRandom(1))
    expect(targetAt(s, 0.5, 0).L).toBeGreaterThan(targetAt(s, 0.5, 1).L)
  })
})

describe('arrangeGradient', () => {
  const pool = makePool()

  it('fills every cell, with no paint used twice', () => {
    const tiles = arrangeGradient(pool, 8, 5, 123)
    expect(tiles).toHaveLength(40)
    expect(new Set(tiles.map((t) => t.id)).size).toBe(40)
  })

  it('stops when the pool runs out', () => {
    expect(arrangeGradient(pool.slice(0, 10), 8, 5, 1)).toHaveLength(10)
  })

  it('is the same for the same seed and different for another', () => {
    const a = arrangeGradient(pool, 6, 4, 99).map((t) => t.id)
    const b = arrangeGradient(pool, 6, 4, 99).map((t) => t.id)
    const c = arrangeGradient(pool, 6, 4, 100).map((t) => t.id)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('puts lighter paints in the top row than in the bottom row', () => {
    const cols = 8
    const rows = 6
    for (const seed of [1, 2, 3, 4, 5]) {
      const tiles = arrangeGradient(pool, cols, rows, seed)
      const meanL = (row: number) =>
        tiles.slice(row * cols, (row + 1) * cols).reduce((sum, t) => sum + hexToLab(t.hex).L, 0) / cols
      expect(meanL(0)).toBeGreaterThan(meanL(rows - 1))
    }
  })

  it.each([
    [5, 4, 7, ['h11-l4', 'h11-l5', 'h10-l3', 'h7-l3', 'h7-l5', 'h0-l1', 'h11-l3', 'h9-l4', 'h8-l3', 'h7-l4', 'h0-l3', 'h11-l1', 'h10-l4', 'h8-l4', 'h7-l2', 'h1-l1', 'h11-l0', 'h11-l2', 'h10-l0', 'h8-l0']],
    [1, 6, 3, ['h3-l4', 'h4-l4', 'h5-l3', 'h4-l0', 'h6-l1', 'h5-l0']],
    [6, 1, 3, ['h0-l3', 'h1-l2', 'h2-l0', 'h5-l0', 'h6-l2', 'h7-l2']],
    [1, 1, 3, ['h3-l0']],
    [2, 2, 11, ['h6-l4', 'h11-l4', 'h7-l0', 'h11-l0']],
    [8, 5, 123, ['h1-l2', 'h2-l3', 'h4-l4', 'h4-l5', 'h6-l4', 'h7-l2', 'h9-l4', 'h9-l5', 'h1-l4', 'h3-l1', 'h3-l3', 'h5-l3', 'h7-l5', 'h8-l5', 'h9-l3', 'h10-l5', 'h1-l3', 'h2-l1', 'h5-l1', 'h6-l1', 'h6-l5', 'h7-l3', 'h7-l1', 'h10-l4', 'h2-l0', 'h3-l0', 'h5-l2', 'h6-l2', 'h8-l4', 'h7-l0', 'h9-l0', 'h11-l0', 'h0-l0', 'h4-l0', 'h6-l3', 'h5-l0', 'h6-l0', 'h8-l3', 'h8-l0', 'h10-l0']],
  ])('picks the same paints for a %i by %i grid, seed %i', (cols, rows, seed, ids) => {
    expect(arrangeGradient(pool, cols, rows, seed).map((t) => t.id)).toEqual(ids)
  })

  it('picks from the PICK_FROM nearest paints and no further', () => {
    expect(PICK_FROM).toBe(4)
    // One cell, target is the mid grey-ish colour: the pick is one of the 4 nearest paints.
    const greys = Array.from({ length: 10 }, (_, i) => ({ id: `g${i}`, hex: '#808080' }))
    const far = { id: 'far', hex: '#FF0000' }
    const seen = new Set<string>()
    for (let seed = 0; seed < 200; seed++) seen.add(arrangeGradient([far, ...greys], 1, 1, seed)[0]!.id)
    expect(seen.has('far')).toBe(false)
    expect(seen.size).toBe(4)
  })
})
