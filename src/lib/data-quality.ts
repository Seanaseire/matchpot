// Rules for leaving a source row out of the catalogue. Pure: no file or database access.
// Every excluded row is listed, with its reason, in data/excluded.md (npm run data:check).

import { hexToRgb } from './colour/convert'

export type ExclusionReason = 'not-a-colour' | 'colour-looks-wrong'

/**
 * Products with no colour of their own: thinners, mediums, varnishes and the like.
 * "Medium" is also a shade ("Medium Blue", "Cadmium-free Red Medium"), so it only counts as a
 * product at the end of a name with no colour word before it ("Contrast Medium").
 */
const NOT_A_COLOUR =
  /\b(thinners?|cleaner|reducer|retarder|flow improver|varnish|stormshield|lahmian|medium xpress)\b|'ardcoat|(?<!\b(red|yellow|green|blue|orange|violet|purple|magenta|pink|brown|grey|gray|olive|flesh|fleshtone|sea grey|sea gray)) medium$|^medium$/i

/** Pure white is a placeholder unless the paint is called white, or is a known white. */
// "Branco" is Portuguese for white (Acrilex, Tom Colors).
const WHITE_NAME = /white|snow|branco|^blackstone void 5$/i

/** A clear or base with no colour named, for example "Clear", "Flat clear", "Gloss Clear". */
const PLAIN_CLEAR = /^(flat |matt |matte |semi[- ]gloss |gloss |satin )?(clear|base)$/i

/** Names where a near-white or pale grey is believable. */
const PALE_NAME =
  /white|branco|ivory|bone|skull|parchment|cream|snow|ice|pale|light|mist|chalk|ash|smoke|frost|cloud|sky|vapou?r|stone|plaster|pearl|silver|alumin|chrome|grey|gray|ghost|titanium|zinc|unbleached|primer|neutral|transparent/i

/**
 * Why a row should be left out, or null to keep it.
 * - not-a-colour: matching it against paints means nothing (a varnish is not white).
 * - colour-looks-wrong: near-white and colourless, but the name says otherwise, for example
 *   "Burnt Umber" at #F1F1F1. These usually come from sampling a photo's background.
 */
export function exclusionReason(name: string, hex: string): ExclusionReason | null {
  const n = name.trim()
  if (NOT_A_COLOUR.test(n) || PLAIN_CLEAR.test(n)) return 'not-a-colour'
  const { r, g, b } = hexToRgb(hex)
  const min = Math.min(r, g, b)
  const max = Math.max(r, g, b)
  if (min >= 254 && !WHITE_NAME.test(n)) return 'colour-looks-wrong'
  if (min > 232 && max - min < 10 && !PALE_NAME.test(n)) return 'colour-looks-wrong'
  return null
}

/** Tidies a name from the source: drops markup, stray image file extensions and bottle sizes. */
export function cleanName(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    // HTML escapes left in by the source, for example "Rubber &amp; Tires".
    .replace(/&(amp|quot|apos|#39|lt|gt|nbsp);/g, (_, e: string) => ({ amp: '&', quot: '"', apos: "'", '#39': "'", lt: '<', gt: '>', nbsp: ' ' })[e]!)
    .replace(/\.(jpe?g|png|webp|gif)$/i, '')
    // Trademark signs after product names, for example "Gloss™" (Apple Barrel, FolkArt).
    .replace(/[™®]/g, '')
    // Bottle sizes, for example "Interior Steel Grey 10ml" (AK Real Colors).
    .replace(/\s*\(?\d+\s?ml\)?$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}
