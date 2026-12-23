import { hexToRgb } from './convert'

function channel(c: number): number {
  const s = c / 255
  // s is a whole number over 255 and never equals 0.03928, so < and <= agree.
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

/** WCAG contrast ratio between two colours, from 1 to 21. */
export function contrastRatio(hexA: string, hexB: string): number {
  const a = luminance(hexA)
  const b = luminance(hexB)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** Black or white, whichever is more readable on the given background. */
export function textColourOn(hex: string): '#000000' | '#FFFFFF' {
  // black and white tie only at a luminance of about 0.179, which no 8-bit colour reaches exactly.
  return contrastRatio(hex, '#000000') >= contrastRatio(hex, '#FFFFFF') ? '#000000' : '#FFFFFF'
}

const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0')

/** `top` drawn at `alpha` over `bottom`, as the browser composites opacity. */
export function blend(top: string, bottom: string, alpha: number): string {
  const t = hexToRgb(top)
  const b = hexToRgb(bottom)
  return `#${toHex(t.r * alpha + b.r * (1 - alpha))}${toHex(t.g * alpha + b.g * (1 - alpha))}${toHex(t.b * alpha + b.b * (1 - alpha))}`
}

/** WCAG AA for normal-size text. */
export const MIN_TEXT_CONTRAST = 4.5

/**
 * The opacity for quieter text (a brand line, a hex code) in `textColourOn(background)` over a
 * paint colour: `wanted` where that still reads, else the lowest step of 0.05 above it that
 * reaches MIN_TEXT_CONTRAST. Full ink always does: the better of black and white has at least
 * 4.58:1 on any colour.
 */
export function legibleOpacity(background: string, wanted: number): number {
  const ink = textColourOn(background)
  let a = wanted
  // at a = 1 the ink is full strength, which always reads (4.58:1 at worst), and no step lands exactly on MIN_TEXT_CONTRAST.
  while (a < 1 && contrastRatio(blend(ink, background, a), background) < MIN_TEXT_CONTRAST) a = Math.round((a + 0.05) * 100) / 100
  return Math.min(a, 1)
}
