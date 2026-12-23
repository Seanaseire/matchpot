// Colour conversion. Pure functions: no framework, database or I/O imports.

export interface Rgb {
  r: number
  g: number
  b: number
}

export interface Lab {
  L: number
  a: number
  b: number
}

const HEX_RE = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i

/** True when the text is a 3 or 6 digit hex colour, with or without the leading #. */
export function isHex(text: string): boolean {
  return HEX_RE.test(text.trim())
}

/** Normalises "#abc", "abc" or "AABBCC" to "#AABBCC". Returns null if it is not a hex colour. */
export function normaliseHex(text: string): string | null {
  const m = HEX_RE.exec(text.trim())
  if (!m) return null
  let digits = m[1]!
  if (digits.length === 3) digits = [...digits].map((c) => c + c).join('')
  return '#' + digits.toUpperCase()
}

export function hexToRgb(hex: string): Rgb {
  const norm = normaliseHex(hex)
  if (!norm) throw new Error(`Not a hex colour: ${hex}`)
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  }
}

// D65 reference white, 2 degree observer. Its Y is 1, so Y needs no scaling.
const WHITE = { x: 0.95047, z: 1.08883 }

function srgbToLinear(channel: number): number {
  const c = channel / 255
  // c is a whole number over 255 and never equals 0.04045, so < and <= agree.
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function labF(t: number): number {
  const delta = 6 / 29
  // t would have to equal (6/29)^3 exactly, which no 8-bit colour reaches.
  return t > delta ** 3 ? Math.cbrt(t) : t / (3 * delta ** 2) + 4 / 29
}

export function rgbToLab({ r, g, b }: Rgb): Lab {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)
  const x = 0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb
  const z = 0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb
  const fx = labF(x / WHITE.x)
  const fy = labF(y)
  const fz = labF(z / WHITE.z)
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) }
}

export function hexToLab(hex: string): Lab {
  return rgbToLab(hexToRgb(hex))
}
