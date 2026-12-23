// URLs for the palette generator. Pure.
//
// A shared palette:  /palette?p=id1,id2,id3,id4,id5&lock=0,2&h=triadic&b=citadel,vallejo
//                    (the Link button on the generator copies this).
// A starting point:  /palette?from=<paint id> or /palette?hex=<RRGGBB>.
// A build request:   /api/palette?<any of the above>&gen=<seed>. Locked slots are kept.
//
// Plain /palette shows random colours: h=random is the default and is left out. h=any picks a
// harmony at random. Generating and locking happen on the page, so the
// address bar does not change.

import { normaliseHex } from './colour/convert'
import { clampPaletteSize, DEFAULT_PALETTE_SIZE, HARMONY_IDS, MAX_PALETTE_SIZE, MIN_PALETTE_SIZE } from './colour/palette'
import type { HarmonyId } from './colour/harmony'

/** A harmony, "any" (a harmony picked at random) or "random" (random colours, the default). */
export type HarmonyChoice = HarmonyId | 'any' | 'random'

export interface PaletteQuery {
  /** The paints shown, by slot. Empty when there is no palette yet. */
  paints: string[]
  /** Locked slot indices. */
  locked: number[]
  harmony: HarmonyChoice
  /** Brand ids to draw from. Empty means all. */
  brands: string[]
  /** Brand ids never to draw from. */
  excludeBrands: string[]
  /** The harmony used last time, when `harmony` is "any". Shown, not used. */
  made?: HarmonyId
  /** Number of colours to build, 2 to 10. Matches paints unless a colour is being added. */
  size: number
  /** Set when a new palette should be built. */
  gen?: number
  from?: string
  /** Six hex digits, uppercase, no #. */
  hex?: string
  /** The saved palette this was opened from, so Save can overwrite it. Ownership is checked on the server. */
  saved?: string
  /** Only the viewer's own paints (their collection). Left out of shared links. */
  own?: boolean
}

type Params = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined)
const list = (v: string | string[] | undefined) =>
  (one(v) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const isHarmony = (v: string | undefined): v is HarmonyId => !!v && (HARMONY_IDS as string[]).includes(v)

/**
 * Reads the query. Unknown paints and brands are dropped, using the checks passed in. A shown
 * palette must have 2 to 10 paints, all known, or it is treated as missing.
 */
export function parsePaletteQuery(
  params: Params,
  known: { paint: (id: string) => boolean; brand: (id: string) => boolean },
): PaletteQuery {
  const paints = list(params.p)
  const validPaints =
    paints.length >= MIN_PALETTE_SIZE && paints.length <= MAX_PALETTE_SIZE && paints.every(known.paint) ? paints : []
  const locked = [...new Set(list(params.lock).map(Number))]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < validPaints.length)
    .sort((a, b) => a - b)
  const h = one(params.h)
  const gen = Number(one(params.gen))
  const from = one(params.from)
  // the fallback only has to be text that is not a hex colour, and any other text gives the same null.
  const hex = normaliseHex(one(params.hex) ?? '')
  const made = one(params.made)
  const n = Number(one(params.n))
  const saved = one(params.saved)
  const own = one(params.own) === '1'
  const chosen = list(params.b)

  return {
    paints: validPaints,
    locked,
    harmony: isHarmony(h) ? h : h === 'any' ? 'any' : 'random',
    brands: [...new Set(chosen.filter(known.brand))],
    // A brand cannot be both chosen and left out; chosen wins.
    excludeBrands: [...new Set(list(params.xb).filter(known.brand))].filter((id) => !chosen.includes(id)),
    made: isHarmony(made) ? made : undefined,
    size: Number.isInteger(n) ? clampPaletteSize(n) : validPaints.length || DEFAULT_PALETTE_SIZE,
    gen: Number.isInteger(gen) && gen >= 0 && gen < 2 ** 32 ? gen : undefined,
    from: from && known.paint(from) ? from : undefined,
    hex: hex ? hex.slice(1) : undefined,
    saved: saved && /^[a-z0-9]{1,40}$/.test(saved) ? saved : undefined,
    own: own || undefined,
  }
}

/** Builds a /palette URL. Leaves out empty and default values. */
export function paletteHref(q: Partial<PaletteQuery>): string {
  const parts: string[] = []
  if (q.paints?.length) parts.push(`p=${q.paints.map(encodeURIComponent).join(',')}`)
  if (q.locked?.length) parts.push(`lock=${q.locked.join(',')}`)
  if (q.harmony && q.harmony !== 'random') parts.push(`h=${q.harmony}`)
  if (q.made && q.harmony === 'any') parts.push(`made=${q.made}`)
  if (q.excludeBrands?.length) parts.push(`xb=${q.excludeBrands.map(encodeURIComponent).join(',')}`)
  if (q.brands?.length) parts.push(`b=${q.brands.map(encodeURIComponent).join(',')}`)
  if (q.from) parts.push(`from=${encodeURIComponent(q.from)}`)
  if (q.hex) parts.push(`hex=${q.hex}`)
  if (q.size !== undefined && q.size !== (q.paints?.length || DEFAULT_PALETTE_SIZE)) parts.push(`n=${q.size}`)
  if (q.gen !== undefined) parts.push(`gen=${q.gen}`)
  if (q.saved) parts.push(`saved=${q.saved}`)
  if (q.own) parts.push('own=1')
  return parts.length ? `/palette?${parts.join('&')}` : '/palette'
}
