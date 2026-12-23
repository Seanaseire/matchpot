import { describe, expect, it, vi } from 'vitest'

import { checkCollection } from '@/lib/collection-check'
import { DEFAULT_THRESHOLDS, type PaintWithLab } from '@/lib/colour/match'

// The distance between two paints is the second paint's lab.L, so a test can ask for exactly
// the threshold.
vi.mock('@/lib/colour/ciede2000', () => ({
  deltaE2000: (_a: { L: number }, b: { L: number }) => b.L,
}))

const paint = (id: string, l: number): PaintWithLab & { brandName: string } => ({
  id,
  brand: 'a',
  brandName: 'A',
  range: null,
  name: id,
  code: null,
  hex: '#808080',
  type: 'paint',
  finish: 'matt',
  lab: { L: l, a: 0, b: 0 },
})

describe('checkCollection threshold', () => {
  it('keeps a paint exactly as far as a close match and drops one just beyond', () => {
    const close = DEFAULT_THRESHOLDS.closeMax
    const check = checkCollection([paint('want', 50)], [paint('on-edge', close), paint('beyond', close + 0.001)])
    expect(check.want).toEqual({
      owned: false,
      standIns: [{ id: 'on-edge', name: 'on-edge', brandName: 'A', code: null, hex: '#808080', distance: close }],
    })
  })
})