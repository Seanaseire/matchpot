// Works out a paint's type and finish from its brand, range, name and code. Pure.
//
// The source data has neither field, and no manufacturer publishes them as data. Most of it
// follows from the range (Citadel "Shade" is a wash, Tamiya "Acrylics Mini Flat" is matt) and
// from words in the name ("Metallic", "Semi gloss"). Anything that cannot be worked out is
// left null, which never counts as a mismatch.

export const PAINT_TYPES = ['paint', 'primer', 'wash', 'contrast', 'ink', 'glaze', 'effect'] as const
export type PaintType = (typeof PAINT_TYPES)[number]

export const FINISHES = ['matt', 'satin', 'gloss', 'metallic'] as const
export type Finish = (typeof FINISHES)[number]

export interface Attributes {
  type: PaintType | null
  finish: Finish | null
}

interface Input {
  brand: string
  range: string | null
  name: string
  code: string | null
}

// Type, from the range first, then the name.
const TYPE_BY_RANGE: Array<[RegExp, PaintType]> = [
  [/\b(shade|wash|tone)\b|quickshade/i, 'wash'],
  [/contrast|speedpaint|xpress|instant colou?rs/i, 'contrast'],
  [/inktensity|\binks?\b/i, 'ink'],
  [/glaze|glazing|transparent|\bclear\b/i, 'glaze'],
  [/primer|undercoat/i, 'primer'],
  [/technical|weathering|special fx|\bfx\b|soil works|auxiliary|pure.*pigment/i, 'effect'],
]

// "Shade" and "Tone" are left out: in names they usually mean a tint ("Blue Green Shade",
// "Skin Tone"). Citadel shades and Army Painter tones are found by their ranges instead.
const TYPE_BY_NAME: Array<[RegExp, PaintType]> = [
  [/\bwash$|quickshade/i, 'wash'],
  // Tamiya and others sell transparent tints as "Clear red" and so on.
  [/^clear (?!coat)\w|\bclear$/i, 'glaze'],
  [/\bink\b/i, 'ink'],
  [/\bglaze\b/i, 'glaze'],
  [/\bprimer\b/i, 'primer'],
]

// Citadel spray cans are primers (Chaos Black, Wraithbone and so on).
const PRIMER_RANGES: Record<string, RegExp> = { citadel: /^spray$/i }

// Metallic, from the range.
const METALLIC_RANGE = /metal|metallics|liquid gold|alchemy|pearl|glitter/i

// Metallic, from words in the name. Word boundaries keep "Golden Yellow" and "Ironjawz Yellow" out.
const METALLIC_WORDS =
  /\b(metallic|metal|silver|gold|bronze|copper|brass|steel|iron|chrome|chromium|alumin(i)?um|gunmetal|pewter|platinum|mithril|electrum|alloy|tin|nickel|iridescent|pearl)\b/i

// Names that contain a metal word but are not metallic paints.
// Several are pigment names (Chromium Oxide Green) or flat military colours (Steel Grey).
const NOT_METALLIC =
  /steel legion|steel (blue|grey|gray)|bronze (green|brown|yellow)|bronzed? flesh|copper brown|gold (brown|yellow)|green gold|silver grey|iron oxide|chromium oxide|pearl (skin|white|grey|gray)|titanium white|zinc white/i

// Citadel metallics whose names give no hint.
const CITADEL_METALLICS =
  /leadbelcher|ironbreaker|retributor|chainmail|necron compound|golden griffon|gehenna|auric|liberator|balthasar|sycorax|hashut|fulgurite|canoptek|warplock|castellax|skullcrusher|runefang|stormhost|runelord|brass scorpion|tin bitz|dwarf bronze|shining gold|burnished gold|boltgun|terminatus/i

// Brands whose standard paints dry matt. Washes, contrast and the like are left null. Mr Hobby
// and Mr Paint lacquers vary by paint, so they are left out and only names decide.
const MATT_BRANDS = new Set([
  'citadel',
  'army-painter',
  'vallejo',
  'scale75',
  'ak',
  'ak-real-colors',
  'ammo',
  'mission-models',
  'pro-acryl',
  'reaper',
  'green-stuff-world',
  'foundry',
  'two-thin-coats',
  'tone-pro',
  'warcolours',
  'p3',
  'coat-d-arms',
  'kimera-kolors',
])

// Ranges that are gloss throughout, by brand.
const GLOSS_RANGES: Record<string, RegExp> = { 'mr-paint': /\bcar\b/i, folkart: /^shiny$/i }

function inferType({ brand, range, name }: Input): PaintType {
  if (range && PRIMER_RANGES[brand]?.test(range)) return 'primer'
  for (const [re, type] of TYPE_BY_RANGE) if (range && re.test(range)) return type
  for (const [re, type] of TYPE_BY_NAME) if (re.test(name)) return type
  return 'paint'
}

function isMetallic({ brand, range, name }: Input): boolean {
  if (range && METALLIC_RANGE.test(range)) return true
  if (NOT_METALLIC.test(name)) return false
  if (METALLIC_WORDS.test(name)) return true
  return brand === 'citadel' && CITADEL_METALLICS.test(name)
}

function inferFinish(input: Input, type: PaintType): Finish | null {
  const { brand, range, name, code } = input
  if (isMetallic(input)) return 'metallic'

  // Words in the name or range win over brand defaults.
  const text = [name, range].join(' ')
  if (/semi[- ]?gloss|satin/i.test(text)) return 'satin'
  if (/\bgloss\b/i.test(text)) return 'gloss'
  if (/\b(flat|matt|matte)\b/i.test(text)) return 'matt'

  if (brand === 'tamiya' && code) {
    if (/^XF-/i.test(code)) return 'matt' // XF: flat acrylics
    if (/^X-/i.test(code)) return 'gloss' // X: gloss acrylics
    if (/^TS-/i.test(code)) return 'gloss' // TS sprays are gloss unless named otherwise
    if (/^AS-/i.test(code)) return 'matt' // aircraft sprays are flat
  }
  // Revell's enamels are sold in matt, silk (satin), gloss and metallic; the range says which.
  if (brand === 'revell' && range && /\bsilk\b/i.test(range)) return 'satin'
  if (brand === 'liquitex') return 'satin' // Heavy Body dries satin to gloss
  if (range && GLOSS_RANGES[brand]?.test(range)) return 'gloss'

  if (MATT_BRANDS.has(brand) && (type === 'paint' || type === 'primer')) return 'matt'
  return null
}

export function inferAttributes(input: Input): Attributes {
  const type = inferType(input)
  return { type, finish: inferFinish(input, type) }
}

/** Display text, for example "Metallic". */
export const attributeLabel = (value: string | null): string =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Unknown'

/**
 * Narrows what a form field holds to a type or a finish. The submission form and the review form
 * both keep these as plain strings, with "" for "not set", while the schema wants the real union
 * or null.
 *
 * Anything unrecognised becomes null, which the schema reads as "work it out from the brand,
 * range, name and code". The only source is a select with fixed options, so that cannot happen in
 * practice; it is a safe answer rather than a silenced cast.
 */
export const toPaintType = (value: string): PaintType | null =>
  (PAINT_TYPES as readonly string[]).includes(value) ? (value as PaintType) : null

export const toFinish = (value: string): Finish | null =>
  (FINISHES as readonly string[]).includes(value) ? (value as Finish) : null
