// Checks a project's paints against the viewer's collection. Pure.
//
// Each paint is either owned, or not owned with the closest paints the viewer does own that
// could stand in for it: any brand, a compatible type and finish (the same rules as matching),
// and no further than a close match.

import { deltaE2000 } from './colour/ciede2000'
import { compatible, DEFAULT_THRESHOLDS, productKey, type PaintWithLab } from './colour/match'

/** Owned stand-ins shown for each paint the viewer does not own. */
export const STAND_INS_MAX = 3

export interface StandIn {
  id: string
  name: string
  brandName: string
  code: string | null
  hex: string
  distance: number
}

export type PaintCheck = { owned: true } | { owned: false; standIns: StandIn[] }

/** By paint id. Paints not in the catalogue are left out. */
export type CollectionCheck = Record<string, PaintCheck>

type CheckPaint = PaintWithLab & { brandName: string }

export function checkCollection(
  wanted: readonly CheckPaint[],
  owned: readonly CheckPaint[],
  max = STAND_INS_MAX,
): CollectionCheck {
  const ownedIds = new Set(owned.map((p) => p.id))
  const result: CollectionCheck = {}
  for (const paint of wanted) {
    if (ownedIds.has(paint.id)) {
      result[paint.id] = { owned: true }
      continue
    }
    const candidates: Array<{ paint: CheckPaint; distance: number }> = []
    for (const o of owned) {
      if (!compatible(paint, o)) continue
      const distance = deltaE2000(paint.lab, o.lab)
      if (distance <= DEFAULT_THRESHOLDS.closeMax) candidates.push({ paint: o, distance })
    }
    candidates.sort((a, b) => a.distance - b.distance || a.paint.id.localeCompare(b.paint.id))
    // The source lists some paints under two ranges with different ids: show each product once
    // (productKey in src/lib/colour/match.ts).
    const seen = new Set<string>()
    const standIns: StandIn[] = []
    for (const { paint: o, distance } of candidates) {
      const key = productKey(o)
      if (seen.has(key)) continue
      seen.add(key)
      standIns.push({ id: o.id, name: o.name, brandName: o.brandName, code: o.code, hex: o.hex, distance })
      if (standIns.length === max) break
    }
    result[paint.id] = { owned: false, standIns }
  }
  return result
}
