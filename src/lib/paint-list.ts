// A list of paints as CSV, for importing into a collection. Pure.
//
// The format is meant to be easy for people and AI tools to write the same way every time:
//
//   brand,name,code,range
//   Citadel,Macragge Blue,,Base
//   Vallejo,Flat Red,70.957,Model Color
//   Tamiya,Flat Black,XF-1,
//
// Writers should follow PAINT_LIST_RULES exactly. The reader is more forgiving: columns in
// any order and any letter case, extra columns ignored, blank lines skipped, brand aliases
// ("Games Workshop" for Citadel) accepted. See docs/paint-list-csv.md.

export const PAINT_LIST_COLUMNS = ['brand', 'name', 'code', 'range'] as const
export const PAINT_LIST_HEADER = PAINT_LIST_COLUMNS.join(',')
/** Rows read at most, and text accepted at most. A list past these is refused, not cut. */
export const PAINT_LIST_MAX_ROWS = 3000
export const PAINT_LIST_MAX_CHARS = 400_000
/** Bounds keep fuzzy matching proportional to a legitimate catalogue entry. */
export const PAINT_LIST_FIELD_MAX = { brand: 40, name: 80, code: 30, range: 60 } as const
/** Maximum dynamic-programming cells spent on fuzzy misses in one preview. */
export const PAINT_LIST_FUZZY_CELL_MAX = 5_000_000

export class PaintListTooComplex extends Error {
  constructor() {
    super('The list needs too much fuzzy matching.')
  }
}

type FuzzyBudget = { remaining: number }

export const PAINT_LIST_TEMPLATE = `${PAINT_LIST_HEADER}
Citadel,Macragge Blue,,Base
Vallejo,Flat Red,70.957,Model Color
Tamiya,Flat Black,XF-1,
`

/** The format, written for an AI tool (or a person) that has to produce the file. */
export function paintListInstructions(brandNames: readonly string[]): string {
  return `Make a CSV file listing my paints, for import into Matchpot (matchpot.io). Follow these rules exactly.

1. The first line is exactly: ${PAINT_LIST_HEADER}
2. Then one line per paint, with exactly 4 fields in that order. Leave a field empty if you do not know it, but keep its comma.
3. brand: the maker, using one of these names: ${brandNames.join(', ')}.
4. name: the paint's name as printed on the pot or bottle, without the brand or code. For example "Macragge Blue", not "Citadel Macragge Blue".
5. code: the maker's product code if it has one, exactly as printed (for example 70.957, XF-1, WP1101). Leave it empty for paints without codes, such as Citadel.
6. range: the product line (for example Base, Layer, Shade, Contrast, Model Color, Game Color, Warpaints Fanatic, Speedpaint). Leave it empty if unsure.
7. Put a field in double quotes if it contains a comma, and write a double quote inside it as two double quotes.
8. Nothing else: no notes, no totals, no blank lines, no extra columns, no code fences. One paint per line, each paint once.

Example:
${PAINT_LIST_TEMPLATE}`
}

/** One CSV field: quoted when it holds a comma, quote or line break. */
function csvField(value: string | null): string {
  let v = value ?? ''
  // Spreadsheet programs treat these prefixes as formulas. A leading apostrophe keeps the
  // exported value as text; include whitespace before a marker because some importers trim it.
  if (/^(?:[\t\r\n]|[ \t\r\n]*[=+\-@])/.test(v)) v = `'${v}`
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/**
 * Writes paints in the import format, sorted by brand, range and name, so the file can be
 * imported again (here or into another account). Starts with a byte order mark so
 * spreadsheet programs read it as UTF-8.
 */
export function writePaintList(paints: ReadonlyArray<{ brandName: string; name: string; code: string | null; range: string | null }>): string {
  const sorted = [...paints].sort(
    (a, b) => a.brandName.localeCompare(b.brandName) || (a.range ?? '').localeCompare(b.range ?? '') || a.name.localeCompare(b.name),
  )
  const lines = sorted.map((p) => [p.brandName, p.name, p.code, p.range].map(csvField).join(','))
  return `\uFEFF${[PAINT_LIST_HEADER, ...lines].join('\r\n')}\r\n`
}

export interface PaintListRow {
  /** Line number in the file, from 1, for messages. */
  line: number
  brand: string
  name: string
  code: string
  range: string
}

export type ParsedPaintList = { ok: true; rows: PaintListRow[] } | { ok: false; error: string }

/** Splits CSV text into records: commas, double-quoted fields with "" for a quote, any line ending. */
export function parseCsv(text: string): Array<{ line: number; cells: string[] }> {
  const records: Array<{ line: number; cells: string[] }> = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else {
        if (c === '\n') line++
        cell += c
      }
    } else if (c === '"' && cell.trim() === '') {
      cell = ''
      quoted = true
    } else if (c === ',') {
      cells.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      cells.push(cell)
      records.push({ line: start, cells })
      cells = []
      cell = ''
      line++
      start = line
    } else cell += c
  }
  if (cell !== '' || cells.length) {
    cells.push(cell)
    records.push({ line: start, cells })
  }
  return records
}

/** Reads a paint list. Lines without a brand or a name are skipped, as are blank ones. */
export function parsePaintList(input: string): ParsedPaintList {
  if (input.length > PAINT_LIST_MAX_CHARS) return { ok: false, error: 'That file is too large. Split it into smaller lists.' }
  // Drop a byte order mark, and code fences an AI tool may have wrapped the list in.
  const text = input.replace(/^\uFEFF/, '').replace(/^\s*```[a-z]*\s*$/gim, '')
  const records = parseCsv(text).filter((r) => r.cells.some((c) => c.trim() !== ''))
  if (records.length === 0) return { ok: false, error: 'The list is empty.' }

  const header = records[0]!.cells.map((c) => c.trim().toLowerCase())
  const hasHeader = header.includes('brand') && header.includes('name')
  // Without a header, assume the columns are in the documented order.
  const index = Object.fromEntries(PAINT_LIST_COLUMNS.map((col, i) => [col, hasHeader ? header.indexOf(col) : i])) as Record<(typeof PAINT_LIST_COLUMNS)[number], number>
  const body = hasHeader ? records.slice(1) : records
  if (body.length > PAINT_LIST_MAX_ROWS) return { ok: false, error: `A list can have at most ${PAINT_LIST_MAX_ROWS} paints.` }

  // An index of -1 (a column the header lacks) reads undefined, so the cell is empty.
  const cell = (cells: string[], i: number) => (cells[i] ?? '').trim()
  const rows = body
    .map((r) => ({ line: r.line, brand: cell(r.cells, index.brand), name: cell(r.cells, index.name), code: cell(r.cells, index.code), range: cell(r.cells, index.range) }))
    .filter((r) => r.brand !== '' && r.name !== '')
  const fields = Object.keys(PAINT_LIST_FIELD_MAX) as Array<keyof typeof PAINT_LIST_FIELD_MAX>
  for (const row of rows) {
    const tooLong = fields.find((field) => row[field].length > PAINT_LIST_FIELD_MAX[field])
    if (tooLong) return { ok: false, error: `Line ${row.line}: ${tooLong} is too long.` }
  }
  if (rows.length === 0) return { ok: false, error: 'No paints found. Each line needs at least a brand and a name.' }
  return { ok: true, rows }
}

export interface ListPaint {
  id: string
  /** Brand id. */
  brand: string
  name: string
  code: string | null
  range: string | null
}

export interface ListBrand {
  id: string
  name: string
  aliases: readonly string[]
}

export type ResolvedRow =
  | { status: 'found'; row: PaintListRow; paintId: string }
  /** Several paints fit and the range did not decide; the first is taken. */
  | { status: 'guessed'; row: PaintListRow; paintId: string; others: number }
  /** No exact match, but a close one: a typo, the brand in the name, an extra word. `likely` ones are worth taking as they are. */
  | { status: 'suggested'; row: PaintListRow; paintId: string; likely: boolean }
  | { status: 'not-found'; row: PaintListRow; reason: string }

/** Letters and digits only, lower case: "Bugman's Glow" and "bugmans glow" compare equal. */
const key = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')
// Names also drop a possessive s, since sources differ ("Bugman's Glow", "Bugman Glow").
const nameKey = (s: string) => key(s.replace(/'s\b/gi, ''))

// When several paints share a name and no range decides, prefer the everyday pot over these.
const UNLIKELY_RANGE = /\b(air|spray|primer|discontinued|foundation)\b/i

/** Edits between two strings, a swap of neighbours counting as one ("orgyn" to "ogryn" is 1). */
export function editDistance(a: string, b: string): number {
  // Each row is allocated at full width up front. Growing a row element by element makes the
  // engine rebuild it repeatedly, and this is the hot loop of a large import.
  const d = Array.from({ length: a.length + 1 }, (_, i) => {
    const row = new Array<number>(b.length + 1)
    row[0] = i
    return row
  })
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      // At i or j below 2 one side reads undefined, which never equals a character.
      if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
    }
  }
  return d[a.length]![b.length]!
}

/**
 * The same adjacent-swap edit distance, but only inside the diagonal band that can still finish
 * within `max`. Returns null as soon as the threshold is impossible. Fuzzy import matching only
 * needs to know whether a name can clear its score floor, so it must not build an unbounded
 * matrix for every catalogue name.
 */
function editDistanceWithin(a: string, b: string, max: number, budget?: FuzzyBudget): number | null {
  if (Math.abs(a.length - b.length) > max) return null
  const unreachable = max + 1
  let twoBack = new Array<number>(b.length + 1).fill(unreachable)
  let previous = Array.from({ length: b.length + 1 }, (_, j) => (j <= max ? j : unreachable))

  for (let i = 1; i <= a.length; i++) {
    const current = new Array<number>(b.length + 1).fill(unreachable)
    if (i <= max) current[0] = i
    const from = Math.max(1, i - max)
    const to = Math.min(b.length, i + max)
    let rowBest = unreachable
    for (let j = from; j <= to; j++) {
      if (budget && --budget.remaining < 0) throw new PaintListTooComplex()
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, twoBack[j - 2]! + 1)
      }
      current[j] = Math.min(value, unreachable)
      rowBest = Math.min(rowBest, current[j]!)
    }
    if (rowBest > max) return null
    twoBack = previous
    previous = current
  }
  return previous[b.length]! <= max ? previous[b.length]! : null
}

/**
 * How alike two keys are, from 0 to 1: 1 is the same, 0.85 and up a likely typo.
 *
 * `floor` is the lowest score the caller cares about. Edit distance is never below the
 * difference in length, so when that alone puts the score under the floor, the edit distance is
 * not worked out at all. A score at or above the floor is always exact; one below it may be an
 * underestimate, which is all a caller comparing against the floor needs. The default of 0 never
 * skips anything.
 */
export function similarity(a: string, b: string, floor = 0, budget?: FuzzyBudget): number {
  if (a === b) return 1
  const longest = Math.max(a.length, b.length)
  // One name inside the other, as with an extra or missing word ("Leadbelcher Metal").
  const contained = Math.min(a.length, b.length) >= 5 && (a.includes(b) || b.includes(a)) ? 0.85 : 0
  // The most the edit-distance score could be, from the length difference alone.
  const ceiling = 1 - Math.abs(a.length - b.length) / longest
  // Below the floor whatever the edits turn out to be, so `contained` is already the answer.
  if (ceiling < floor) return contained
  const maxDistance = floor > 0 ? Math.floor((1 - floor) * longest + Number.EPSILON) : longest
  const distance = floor > 0 ? editDistanceWithin(a, b, maxDistance, budget) : editDistance(a, b)
  const byEdits = distance === null ? 0 : 1 - distance / longest
  return Math.max(byEdits, contained)
}

/** Suggestions at or above this are shown; at or above LIKELY they are ticked to add. */
const SUGGEST = 0.7
const LIKELY = 0.85

/**
 * Picks one paint from several of the same name or code: by range if given (the same range
 * first, then one containing the other, so "Speedpaint Set" does not take "Speedpaint Set 2.0"),
 * else the everyday pot.
 */
function pick(candidates: ListPaint[], range: string): { paint: ListPaint; others: number } {
  let pool = candidates
  if (range) {
    const same = pool.filter((p) => p.range && key(p.range) === key(range))
    const inRange = same.length > 0 ? same : pool.filter((p) => p.range && (key(p.range).includes(key(range)) || key(range).includes(key(p.range))))
    if (inRange.length > 0) pool = inRange
  }
  // a missing range and any other text without air, spray, primer, discontinued or foundation both read as an everyday pot, so the fallback text cannot change the order.
  const ranked = [...pool].sort((a, b) => Number(UNLIKELY_RANGE.test(a.range ?? '')) - Number(UNLIKELY_RANGE.test(b.range ?? '')))
  return { paint: ranked[0]!, others: ranked.length - 1 }
}

/** Matches each row to a catalogue paint: brand first, then code, then name, then range. Close misses become suggestions. */
export function resolvePaintList(rows: readonly PaintListRow[], paints: readonly ListPaint[], brands: readonly ListBrand[]): ResolvedRow[] {
  const brandByKey = new Map<string, string>()
  for (const b of brands) for (const n of [b.id, b.name, ...b.aliases]) if (!brandByKey.has(key(n))) brandByKey.set(key(n), b.id)

  // Each paint's name and code are keyed once here, not once per row, and grouped so a row can
  // look its match up instead of scanning the brand. A 3,000-row list against a brand of 300
  // paints would otherwise fold the same 300 names 3,000 times.
  interface Keyed {
    paint: ListPaint
    name: string
  }
  interface BrandIndex {
    byCode: Map<string, Keyed[]>
    /** By keyed name. Iterating it gives each distinct name once, which is what scoring wants. */
    byName: Map<string, Keyed[]>
  }
  const byBrand = new Map<string, BrandIndex>()
  const push = (map: Map<string, Keyed[]>, k: string, keyed: Keyed) => {
    const list = map.get(k)
    if (list) list.push(keyed)
    else map.set(k, [keyed])
  }
  for (const p of paints) {
    let index = byBrand.get(p.brand)
    if (!index) {
      index = { byCode: new Map(), byName: new Map() }
      byBrand.set(p.brand, index)
    }
    const keyed: Keyed = { paint: p, name: nameKey(p.name) }
    push(index.byName, keyed.name, keyed)
    if (p.code) push(index.byCode, key(p.code), keyed)
  }
  const EMPTY: BrandIndex = { byCode: new Map(), byName: new Map() }
  const fuzzyBudget: FuzzyBudget = { remaining: PAINT_LIST_FUZZY_CELL_MAX }

  return rows.map((row): ResolvedRow => {
    // The brand: exact, or the closest within a typo or two.
    const rowBrandKey = key(row.brand)
    let brandId = brandByKey.get(rowBrandKey)
    let brandScore = 1
    // only a shortcut. An exact brand key scores 1 in the search below and wins it, so skipping the shortcut gives the same brand and score, slower.
    if (!brandId) {
      const best = [...brandByKey.entries()].map(([k, id]) => ({ id, s: similarity(rowBrandKey, k, LIKELY, fuzzyBudget) })).sort((a, b) => b.s - a.s)[0]
      if (!best || best.s < LIKELY) return { status: 'not-found', row, reason: `Matchpot does not have the brand "${row.brand}".` }
      brandId = best.id
      brandScore = best.s
    }
    const index = byBrand.get(brandId) ?? EMPTY
    const rowName = nameKey(row.name)

    // Exact: the code, then the name.
    let exact = row.code ? (index.byCode.get(key(row.code)) ?? []) : []
    // A code shared by several paints: the name chooses, where it can.
    const named = exact.filter((p) => p.name === rowName)
    if (named.length > 0) exact = named
    if (exact.length === 0) exact = index.byName.get(rowName) ?? []
    const chosen = () => pick(exact.map((p) => p.paint), row.range)
    if (exact.length > 0 && brandScore === 1) {
      const { paint, others } = chosen()
      return others > 0 ? { status: 'guessed', row, paintId: paint.id, others } : { status: 'found', row, paintId: paint.id }
    }
    if (exact.length > 0) return { status: 'suggested', row, paintId: chosen().paint.id, likely: true }

    // Close: the brand repeated in the name, a typo, an extra or missing word.
    let wanted = rowName
    for (const [bk, id] of brandByKey) if (id === brandId && bk.length >= 2 && wanted.startsWith(bk) && wanted.length > bk.length) wanted = wanted.slice(bk.length)
    let best: { s: number; paints: Keyed[] } | undefined
    for (const [name, keyed] of index.byName) {
      // SUGGEST is the lowest score that can become a suggestion. `brandScore` only ever
      // multiplies it down, so anything below SUGGEST here cannot clear the bar either way.
      const s = similarity(wanted, name, SUGGEST, fuzzyBudget)
      // Strictly greater, so the first of equally close names wins, as sorting them did.
      if (!best || s > best.s) best = { s, paints: keyed }
    }
    const score = (best?.s ?? 0) * brandScore
    if (!best || score < SUGGEST) {
      return { status: 'not-found', row, reason: row.code ? `No ${row.brand} paint with the code ${row.code} or the name "${row.name}".` : `No ${row.brand} paint called "${row.name}".` }
    }
    return { status: 'suggested', row, paintId: pick(best.paints.map((p) => p.paint), row.range).paint.id, likely: score >= LIKELY }
  })
}
