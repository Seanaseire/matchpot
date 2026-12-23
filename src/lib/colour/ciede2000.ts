import type { Lab } from './convert'

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (radians: number) => (radians * 180) / Math.PI

function hueAngle(b: number, aPrime: number): number {
  const h = deg(Math.atan2(b, aPrime))
  // at h = 0 the hue 0 or 360 gives the same mean hue, so h > 0 changes nothing.
  return h >= 0 ? h : h + 360
}

const POW25_7 = 25 ** 7

/**
 * CIEDE2000 colour difference between two Lab colours, following Sharma, Wu and Dalal (2005).
 * About 1 is the smallest difference most people can see side by side. Above about 5 the
 * colours look clearly different.
 */
export function deltaE2000(c1: Lab, c2: Lab): number {
  const cBar = (Math.hypot(c1.a, c1.b) + Math.hypot(c2.a, c2.b)) / 2
  const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + POW25_7)))
  const a1 = (1 + g) * c1.a
  const a2 = (1 + g) * c2.a
  const cp1 = Math.hypot(a1, c1.b)
  const cp2 = Math.hypot(a2, c2.b)
  const hp1 = hueAngle(c1.b, a1)
  const hp2 = hueAngle(c2.b, a2)

  const dL = c2.L - c1.L
  const dC = cp2 - cp1
  const chromaProduct = cp1 * cp2

  // For a neutral colour (chromaProduct 0) the hue means nothing, but dH is 0 then whatever dh is.
  let dh = hp2 - hp1
  // Moving dh by 360 the other way moves dh / 2 by 180 degrees, so sin(dh / 2) is the same.
  if (dh > 180) dh -= 360
  else if (dh < -180) dh += 360
  const dH = 2 * Math.sqrt(chromaProduct) * Math.sin(rad(dh / 2))

  const lBar = (c1.L + c2.L) / 2
  const cBarP = (cp1 + cp2) / 2

  let hBarP: number
  if (Math.abs(hp1 - hp2) <= 180) hBarP = (hp1 + hp2) / 2
  else if (hp1 + hp2 < 360) hBarP = (hp1 + hp2 + 360) / 2
  else hBarP = (hp1 + hp2 - 360) / 2

  const t =
    1 -
    0.17 * Math.cos(rad(hBarP - 30)) +
    0.24 * Math.cos(rad(2 * hBarP)) +
    0.32 * Math.cos(rad(3 * hBarP + 6)) -
    0.2 * Math.cos(rad(4 * hBarP - 63))

  const dTheta = 30 * Math.exp(-(((hBarP - 275) / 25) ** 2))
  const rC = 2 * Math.sqrt(cBarP ** 7 / (cBarP ** 7 + POW25_7))
  const sL = 1 + (0.015 * (lBar - 50) ** 2) / Math.sqrt(20 + (lBar - 50) ** 2)
  const sC = 1 + 0.045 * cBarP
  const sH = 1 + 0.015 * cBarP * t
  const rT = -Math.sin(rad(2 * dTheta)) * rC

  const l = dL / sL
  const c = dC / sC
  const h = dH / sH
  return Math.sqrt(l * l + c * c + h * h + rT * c * h)
}
