// Reads the brand tables in data/raw/ (from github.com/Arcturus5404/miniature-paints).
// Script-only helper: the app reads from the database, not from these files.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { withLab, type Paint, type PaintWithLab } from '../../src/lib/colour/match'
import { inferAttributes } from '../../src/lib/attributes'
import { cleanName, exclusionReason, type ExclusionReason } from '../../src/lib/data-quality'

export const ROOT = join(__dirname, '..', '..')

export interface RawBrand {
  id: string
  name: string
  file: string
  /** Other names people search by. */
  aliases: string[]
  /** Where the colours came from, stored on each paint. Defaults to the community repository. */
  source?: string
  /** More files for the same brand, read after `file` so ids stay unique across them. */
  extra?: Array<{ file: string; source: string }>
}

/** The community repository most brand files come from (data/SOURCES.md). */
export const DEFAULT_SOURCE = 'miniature-paints'

export const RAW_BRANDS: readonly RawBrand[] = [
  // Games Workshop's paints. Sold as Citadel Colour, now under the Warhammer name too.
  { id: 'citadel', name: 'Citadel', file: 'Citadel_Colour.md', aliases: ['Games Workshop', 'GW', 'Warhammer', 'Citadel Colour'], extra: [{ file: 'Citadel_Additions.md', source: 'gw-official' }] },
  { id: 'army-painter', name: 'Army Painter', file: 'Army_Painter.md', aliases: ['The Army Painter', 'Warpaints'] },
  { id: 'tamiya', name: 'Tamiya', file: 'Tamiya.md', aliases: [] },
  { id: 'vallejo', name: 'Vallejo', file: 'Vallejo.md', aliases: ['Acrylicos Vallejo'] },
  { id: 'scale75', name: 'Scale75', file: 'Scale75.md', aliases: ['Scale 75', 'Scalecolor'] },
  { id: 'liquitex', name: 'Liquitex', file: 'Liquitex.md', aliases: [] },
  // Airfix sells Humbrol's paints under the same numbers (Hornby owns both), so it is an alias, not a brand.
  { id: 'humbrol', name: 'Humbrol', file: 'Humbrol.md', aliases: ['Airfix'] },
  { id: 'ak', name: 'AK Interactive', file: 'AK.md', aliases: ['AK', 'AK 3rd Gen'] },
  { id: 'ak-real-colors', name: 'AK Real Colors', file: 'AKRC.md', aliases: ['Real Colors', 'AKRC', 'AK'] },
  { id: 'mr-hobby', name: 'Mr Hobby', file: 'MrHobby.md', aliases: ['Mr Color', 'Mr. Hobby', 'Mr. Color', 'GSI Creos', 'Gunze'] },
  { id: 'mr-paint', name: 'Mr Paint', file: 'MrPaint.md', aliases: ['MRP', 'Mr. Paint'] },
  // Revell's Email Color enamels (the source lists no acrylic Aqua Color). No codes; the ranges are the finishes.
  { id: 'revell', name: 'Revell', file: 'Revell.md', aliases: ['Revell Email Color', 'Email Color', 'Revell Enamel'] },
  { id: 'reaper', name: 'Reaper', file: 'Reaper.md', aliases: ['Reaper Master Series', 'MSP'] },
  { id: 'ammo', name: 'AMMO by Mig', file: 'Mig.md', aliases: ['AMMO', 'Mig', 'Mig Jimenez', 'A.MIG'] },
  { id: 'mission-models', name: 'Mission Models', file: 'MissionModels.md', aliases: ['MMP'] },
  { id: 'pro-acryl', name: 'Pro Acryl', file: 'Monument.md', aliases: ['Monument Hobbies', 'Monument', 'ProAcryl'] },
  { id: 'green-stuff-world', name: 'Green Stuff World', file: 'GreenStuffWorld.md', aliases: ['GSW'] },
  { id: 'foundry', name: 'Foundry', file: 'Foundry.md', aliases: ['Wargames Foundry', 'Foundry Paint System'] },
  // Duncan Rhodes' paints. The source has no codes; ranges are the release waves.
  { id: 'two-thin-coats', name: 'Two Thin Coats', file: 'Duncan.md', aliases: ['Duncan Rhodes', 'Duncan Rhodes Painting Academy', 'TTC'] },
  // Model and miniature paint brands.
  { id: 'italeri', name: 'Italeri', file: 'Italeri.md', aliases: ['Italeri Acrylic'] },
  { id: 'warcolours', name: 'Warcolours', file: 'Warcolours.md', aliases: ['Warcolors'] },
  { id: 'p3', name: 'P3', file: 'P3.md', aliases: ['Formula P3', 'Privateer Press'] },
  { id: 'coat-d-arms', name: "Coat d'Arms", file: 'CoatDArmes.md', aliases: ['Coat d Armes', 'Coat D Armes'] },
  { id: 'kimera-kolors', name: 'Kimera Kolors', file: 'KimeraKolors.md', aliases: ['Kimera'] },
  { id: 'turbo-dork', name: 'Turbo Dork', file: 'TurboDork.md', aliases: [] },
  { id: 'tom-colors', name: 'Tom Colors', file: 'TomColor.md', aliases: ['TomColor', 'Tom Color'] },
  // Craft and artist acrylics that painters also use for miniatures, terrain and models.
  { id: 'apple-barrel', name: 'Apple Barrel', file: 'AppleBarrel.md', aliases: [] },
  { id: 'folkart', name: 'FolkArt', file: 'FolkArt.md', aliases: ['Folk Art', 'Plaid'] },
  { id: 'acrilex', name: 'Acrilex', file: 'Acrilex.md', aliases: [] },
  { id: 'arteza', name: 'Arteza', file: 'Arteza.md', aliases: [] },
  { id: 'golden', name: 'Golden', file: 'Golden.md', aliases: ['Golden Artist Colors'] },
  // Games Workshop's 2026 range: 30 colours in tones 1 (darkest) to 5. Its own brand, not a
  // Citadel range, so Citadel paints get Tone Pro matches. Colours sampled from GW's chart.
  { id: 'tone-pro', name: 'Warhammer Tone Pro', file: 'Warhammer_Tone_Pro.md', aliases: ['Tone Pro', 'Warhammer', 'Games Workshop', 'GW'], source: 'gw-tone-pro-chart' },
]

const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export interface ExcludedRow {
  brand: string
  name: string
  code: string | null
  range: string | null
  hex: string
  reason: ExclusionReason
}

export interface BrandRows {
  paints: PaintWithLab[]
  excluded: ExcludedRow[]
  /** Rows dropped for a missing or inconsistent hex. */
  invalid: number
  /** Where each kept paint's colour came from, by paint id. */
  sources: Map<string, string>
}

/** Every source the import owns: the seed replaces paints from these and keeps the rest. */
export const IMPORTED_SOURCES: readonly string[] = [
  ...new Set(RAW_BRANDS.flatMap((b) => [b.source ?? DEFAULT_SOURCE, ...(b.extra ?? []).map((e) => e.source)])),
]

/** Reads a brand's files. Kept paints have unique ids across them. Excluded rows say why. */
export function readRawBrand(brand: RawBrand): BrandRows {
  const used = new Set<string>()
  // Some files list the same row twice. Identical rows are kept once.
  const seen = new Set<string>()
  const result: BrandRows = { paints: [], excluded: [], invalid: 0, sources: new Map() }
  const files = [{ file: brand.file, source: brand.source ?? DEFAULT_SOURCE }, ...(brand.extra ?? [])]

  for (const { file, source } of files) {
    const lines = readFileSync(join(ROOT, 'data', 'raw', file), 'utf8').split(/\r?\n/)
    const headerIdx = lines.findIndex((l) => l.startsWith('|Name|'))
    if (headerIdx < 0) throw new Error(`No table found in ${file}`)
    const cols = lines[headerIdx]!.split('|').slice(1, -1)

    for (const line of lines.slice(headerIdx + 2)) {
      if (!line.startsWith('|')) continue
      const cells = line.split('|').slice(1, -1)
      if (cells.length !== cols.length) {
        result.invalid++
        continue
      }
      const row = Object.fromEntries(cols.map((c, i) => [c, cleanName(cells[i]!)]))
      const hex = /`(#[0-9A-Fa-f]{6})`/.exec(cells[cols.indexOf('Hex')] ?? '')?.[1]?.toUpperCase()
      const rgb = [row.R, row.G, row.B].map(Number)
      const fromRgb = '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()
      if (!hex || !row.Name || !rgb.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) || fromRgb !== hex) {
        result.invalid++
        continue
      }
      const name = row.Name
      const code = row.Code && row.Code !== 'null' ? row.Code : null
      const range = row.Set || null

      const rowKey = [name, code, range, hex].join('|').toLowerCase()
      if (seen.has(rowKey)) continue
      seen.add(rowKey)

      const reason = exclusionReason(name, hex)
      if (reason) {
        result.excluded.push({ brand: brand.id, name, code, range, hex, reason })
        continue
      }

      const base = `${brand.id}-${slug(code ?? name)}`
      let id = used.has(base) ? `${base}-${slug(range ?? 'x')}` : base
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`
      used.add(id)
      // Finish and type are not in the source. They are worked out from range, name and code.
      const { finish, type } = inferAttributes({ brand: brand.id, range, name, code })
      const paint: Paint = { id, brand: brand.id, range, name, code, hex, finish, type }
      result.paints.push(withLab(paint))
      result.sources.set(id, source)
    }
  }
  return result
}

export const loadRawBrand = (brand: RawBrand): PaintWithLab[] => readRawBrand(brand).paints

export function loadAllRaw(): PaintWithLab[] {
  return RAW_BRANDS.flatMap((b) => loadRawBrand(b))
}

export function loadSample(): PaintWithLab[] {
  const data = JSON.parse(readFileSync(join(ROOT, 'data', 'paints.json'), 'utf8')) as { paints: Paint[] }
  return data.paints.map(withLab)
}

export const brandName = (id: string) => RAW_BRANDS.find((b) => b.id === id)?.name ?? id
