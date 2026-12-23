// The maths behind the colour wheel picker. Pure functions: no framework, database or I/O imports.
//
// The wheel shows hue round the circle (0 degrees at the right, turning clockwise on screen)
// and saturation outwards from the centre. Brightness is a separate slider.

import { hexToRgb, type Rgb } from './convert'

export interface Hsv {
  /** Hue in degrees, 0 up to (not including) 360. */
  h: number
  /** Saturation, 0 to 1. */
  s: number
  /** Brightness, 0 to 1. */
  v: number
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return { r: Math.round(f(5) * 255), g: Math.round(f(3) * 255), b: Math.round(f(1) * 255) }
}

const channel = (n: number) => n.toString(16).padStart(2, '0')

/** "#rrggbb", lowercase. */
export function hsvToHex(hsv: Hsv): string {
  const { r, g, b } = hsvToRgb(hsv)
  return `#${channel(r)}${channel(g)}${channel(b)}`
}

export function hexToHsv(hex: string): Hsv {
  const { r, g, b } = hexToRgb(hex)
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r / 255) h = (((g - b) / 255 / d) % 6) * 60
    else if (max === g / 255) h = ((b - r) / 255 / d + 2) * 60
    else h = ((r - g) / 255 / d + 4) * 60
  }
  return { h: (h + 360) % 360, s: max === 0 ? 0 : d / max, v: max }
}

/**
 * The hue and saturation at a point on a wheel, given its offset from the centre and its
 * radius. Points outside the wheel give the nearest colour on its edge. `inside` says whether
 * the point is on the wheel at all (to draw it).
 */
export function wheelAt(dx: number, dy: number, radius: number): { h: number; s: number; inside: boolean } {
  const distance = Math.hypot(dx, dy)
  const h = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
  return { h, s: Math.min(1, distance / radius), inside: distance <= radius }
}

/** Where a hue and saturation sit on a wheel, as an offset from its centre. The inverse of wheelAt. */
export function wheelPoint(h: number, s: number, radius: number): { dx: number; dy: number } {
  const angle = (h * Math.PI) / 180
  return { dx: Math.cos(angle) * s * radius, dy: Math.sin(angle) * s * radius }
}
