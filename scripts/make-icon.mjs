// Writes src/app/icon.svg: the logo's colour wheel as a favicon.
// SVG has no conic gradient, so the wheel is drawn as 96 thin wedges with the colours
// blended between the same stops as SPECTRUM in src/components/Logo.tsx.
//   node scripts/make-icon.mjs

import { writeFileSync } from 'node:fs'

const STOPS = ['#ff3b3b', '#ffb21e', '#f4e72a', '#45d46b', '#22c3e6', '#3d6cf0', '#a347e6', '#f03ba0']
const WEDGES = 96
const C = 16
const R = 15

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a, b, t) =>
  '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')
const point = (angle) => `${(C + R * Math.cos(angle)).toFixed(2)} ${(C + R * Math.sin(angle)).toFixed(2)}`

let wedges = ''
for (let i = 0; i < WEDGES; i++) {
  const f = (i / WEDGES) * STOPS.length
  const k = Math.floor(f)
  const colour = mix(STOPS[k], STOPS[(k + 1) % STOPS.length], f - k)
  // Start at the top, like the CSS gradient. Overlap slightly so no seams show.
  const a0 = (i / WEDGES) * 2 * Math.PI - Math.PI / 2
  const a1 = ((i + 1.05) / WEDGES) * 2 * Math.PI - Math.PI / 2
  wedges += `<path d="M${C} ${C}L${point(a0)}A${R} ${R} 0 0 1 ${point(a1)}Z" fill="${colour}"/>`
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${wedges}<circle cx="${C}" cy="${C}" r="4.6" fill="#fff"/></svg>\n`
writeFileSync(new URL('../src/app/icon.svg', import.meta.url), svg)
console.log(`Wrote src/app/icon.svg (${svg.length} bytes)`)
