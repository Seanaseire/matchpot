// Phase 0 data spike. Builds data/paints.json from the raw brand files in data/raw/.
//
// Raw files come from https://github.com/Arcturus5404/miniature-paints (MIT, see data/SOURCES.md).
// Run with: node scripts/build-data.mjs
//
// For each brand it keeps one paint per distinct name (the first set seen), sorts by hue,
// then takes SAMPLE_SIZE evenly spaced paints so the sample covers the whole colour range.
// The selection is deterministic, so the output is the same on every run.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SAMPLE_SIZE = 50

const BRANDS = [
  { id: 'citadel', name: 'Citadel', file: 'Citadel_Colour.md' },
  { id: 'army-painter', name: 'Army Painter', file: 'Army_Painter.md' },
  { id: 'tamiya', name: 'Tamiya', file: 'Tamiya.md' },
]

const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

function hueOf(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return -1 // greys sort first, by lightness below
  let h
  if (max === r) h = ((g - b) / d) % 6
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return (h * 60 + 360) % 360
}

// Some names contain markup, for example "IJN gray<br>(Kure Arsenal)". Keep the text only.
const cleanCell = (s) =>
  s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

function parseBrand(brand) {
  const lines = readFileSync(join(root, 'data', 'raw', brand.file), 'utf8').split(/\r?\n/)
  const headerIdx = lines.findIndex((l) => l.startsWith('|Name|'))
  if (headerIdx < 0) throw new Error(`No table found in ${brand.file}`)
  const cols = lines[headerIdx].split('|').slice(1, -1)
  const rows = []
  for (const line of lines.slice(headerIdx + 2)) {
    if (!line.startsWith('|')) continue
    const cells = line.split('|').slice(1, -1)
    if (cells.length !== cols.length) continue
    const row = Object.fromEntries(cols.map((c, i) => [c, cleanCell(cells[i])]))
    const hexMatch = /`(#[0-9A-Fa-f]{6})`/.exec(row.Hex ?? '')
    if (!hexMatch) continue
    const r = Number(row.R)
    const g = Number(row.G)
    const b = Number(row.B)
    if (![r, g, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) continue
    const hex = hexMatch[1].toUpperCase()
    // The hex column and the R, G, B columns must agree.
    const fromRgb = '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()
    if (fromRgb !== hex) continue
    rows.push({
      brand: brand.id,
      range: row.Set || null,
      name: row.Name,
      code: row.Code && row.Code !== 'null' ? row.Code : null,
      hex,
      rgb: [r, g, b],
    })
  }
  return rows
}

function sample(rows, n) {
  const seen = new Set()
  const distinct = rows.filter((p) => {
    const key = p.name.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const keyed = distinct
    .map((p) => ({ p, h: hueOf(...p.rgb), l: p.rgb[0] + p.rgb[1] + p.rgb[2] }))
    .sort((a, b) => a.h - b.h || a.l - b.l || a.p.name.localeCompare(b.p.name))
  if (keyed.length <= n) return keyed.map((k) => k.p)
  const picked = []
  for (let i = 0; i < n; i++) picked.push(keyed[Math.floor((i * keyed.length) / n)].p)
  return picked
}

const paints = []
const summary = []
for (const brand of BRANDS) {
  const all = parseBrand(brand)
  const chosen = sample(all, SAMPLE_SIZE)
  summary.push(`${brand.name}: ${all.length} valid rows, ${chosen.length} sampled`)
  const used = new Set()
  for (const p of chosen) {
    let id = `${brand.id}-${slug(p.code ?? p.name)}`
    if (used.has(id)) id += `-${slug(p.range ?? 'x')}`
    used.add(id)
    paints.push({
      id,
      brand: brand.id,
      range: p.range,
      name: p.name,
      code: p.code,
      hex: p.hex,
      finish: null, // not in the source. Needs a second source.
      type: null, // not in the source. Needs a second source.
      source: 'miniature-paints',
      confidence: 'unverified',
    })
  }
}

const out = {
  generated: 'by scripts/build-data.mjs',
  source: 'https://github.com/Arcturus5404/miniature-paints (MIT)',
  brands: BRANDS.map(({ id, name }) => ({ id, name })),
  paints,
}
writeFileSync(join(root, 'data', 'paints.json'), JSON.stringify(out, null, 2) + '\n')
console.log(summary.join('\n'))
console.log(`Wrote ${paints.length} paints to data/paints.json`)
