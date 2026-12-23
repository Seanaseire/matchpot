// Prints matches for a paint or a hex colour.
//
//   npm run match -- "Abaddon Black"
//   npm run match -- XF-1
//   npm run match -- "#A32F26"
//   npm run match -- "Abaddon Black" --all        use every raw paint, not the 150-paint sample
//   npm run match -- XF-1 --same-brand            include paints from the same brand
//   npm run match -- XF-1 --limit 5               show at most 5 close matches

import { hexToLab, normaliseHex } from '../src/lib/colour/convert'
import { findMatches, type Match, type PaintWithLab } from '../src/lib/colour/match'
import { brandName, loadAllRaw, loadSample } from './lib/raw'

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const limitIdx = args.indexOf('--limit')
const closeLimit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : undefined
if (closeLimit !== undefined && !(Number.isInteger(closeLimit) && closeLimit >= 0)) {
  console.error('--limit needs a whole number')
  process.exit(1)
}
const query = args.find((a, i) => !a.startsWith('--') && !(limitIdx >= 0 && i === limitIdx + 1))

if (!query) {
  console.error('Usage: npm run match -- "<paint name, code or hex>" [--all] [--same-brand] [--limit N]')
  process.exit(1)
}

const paints = flag('--all') ? loadAllRaw() : loadSample()
const label = (p: PaintWithLab) =>
  `${p.hex}  ${brandName(p.brand).padEnd(12)} ${p.name}${p.code ? ` (${p.code})` : ''}${p.range ? `  [${p.range}]` : ''}`

const q = query.trim().toLowerCase()
const found = paints.filter((p) => p.name.toLowerCase() === q || p.code?.toLowerCase() === q)
const hex = normaliseHex(query)

let targets: Array<{ title: string; lab: PaintWithLab['lab']; paint?: PaintWithLab }>
if (found.length > 0) {
  targets = found.map((p) => ({ title: label(p), lab: p.lab, paint: p }))
} else if (hex) {
  targets = [{ title: `${hex}  (colour, not a paint)`, lab: hexToLab(hex) }]
} else {
  const partial = paints.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 10)
  console.error(`No paint named or coded "${query}".`)
  if (partial.length) console.error('Did you mean:\n' + partial.map((p) => '  ' + label(p)).join('\n'))
  process.exit(1)
}

const row = (m: Match) => `  ${m.distance.toFixed(2).padStart(5)}  ${label(m.paint)}`
for (const t of targets) {
  const { exact, close } = findMatches({ lab: t.lab, paint: t.paint }, paints, {
    otherBrandsOnly: !flag('--same-brand'),
    closeLimit,
  })
  console.log(`\n${t.title}`)
  console.log(`Exact (${exact.length})`)
  console.log(exact.length ? exact.map(row).join('\n') : '  none')
  console.log(`Close (${close.length})`)
  console.log(close.length ? close.map(row).join('\n') : '  none')
}
console.log(`\nSearched ${paints.length} paints. Distance is CIEDE2000.`)
