// What a paint is sold in: a pot, a dropper bottle, a spray can and so on. Pure.
//
// The source data does not say. It follows from the brand and range, the same way as type and
// finish (attributes.ts). Brands are added one at a time, from the manufacturers' own product
// listings; any brand or range not covered here gets an empty list, and the paint page leaves
// the row out. A paint sold in more than one format lists them all, in the order given here.

export const CONTAINERS = ['pot', 'dropper', 'flip-top bottle', 'screw-top bottle', 'spray', 'marker', 'jar', 'tin', 'tube'] as const
export type Container = (typeof CONTAINERS)[number]

const LABELS: Record<Container, string> = {
  pot: 'Pot',
  dropper: 'Dropper bottle',
  'flip-top bottle': 'Flip-top bottle',
  'screw-top bottle': 'Screw-top bottle',
  spray: 'Spray can',
  marker: 'Marker',
  jar: 'Jar',
  tin: 'Tin',
  tube: 'Tube',
}

/** Display text, for example "Spray can, Pot". Unknown values are left out. */
export const containersLabel = (values: readonly string[]): string =>
  values.flatMap((v) => (v in LABELS ? [LABELS[v as Container]] : [])).join(', ')

interface Input {
  brand: string
  range: string | null
}

type Rules = { ranges?: Array<[RegExp, Container[]]>; otherwise: Container[] }

// Per brand: range rules tried in order, then the brand's default (empty when unchecked).
const RULES: Record<string, Rules> = {
  // Citadel: every range is a flip-top pot (Base, Layer, Shade, Contrast, Technical, Dry, Air,
  // Glaze, and the discontinued Foundation ranges), except the aerosol primers. The sprays
  // are separate products from the pots of the same name, so each paint has one format.
  citadel: { ranges: [[/^spray$/i, ['spray']]], otherwise: ['pot'] },
  // Warhammer Tone Pro: 12ml flip-top pots.
  'tone-pro': { otherwise: ['pot'] },

  // Brands below follow each manufacturer's own product listings (sources in docs/data-model.md),
  // with the remaining ranges filled in by the site owner. A range with no rule is empty because
  // its container is not known.

  // Army Painter: Warpaints, Fanatic, Air, Speedpaint, the washes, Tone and the sets are 18ml
  // dropper bottles. Colour Primers are spray cans. Quickshade is sold in tins.
  'army-painter': {
    ranges: [
      [/^Warpaints Primer$/i, ['spray']],
      [/^Quickshade/i, ['tin']],
    ],
    otherwise: ['dropper'],
  },
  // Tamiya: TS and AS are spray cans (100ml). The X and XF minis and the LP lacquers are 10ml jars.
  tamiya: { ranges: [[/spray$/i, ['spray']]], otherwise: ['jar'] },
  // Vallejo: most ranges are dropper bottles; Hobby Paint is the 400ml spray. Premium Airbrush,
  // Arte Deco and Wash FX have a flip-top cap. Liquid Gold and Weathering FX have a screw top.
  vallejo: {
    ranges: [
      [/^Hobby Paint$/i, ['spray']],
      [/^(Premium Airbrush Color|Arte Deco|Wash FX)/i, ['flip-top bottle']],
      [/^(Liquid Gold|Weathering FX)$/i, ['screw-top bottle']],
    ],
    otherwise: ['dropper'],
  },
  // Scale75: 17ml dropper bottles, Artist tubes, Soil Works screw-top bottles, Primers spray.
  scale75: {
    ranges: [
      [/^Artist Range$/i, ['tube']],
      [/^Soil Works$/i, ['screw-top bottle']],
      [/^Primers$/i, ['spray']],
    ],
    otherwise: ['dropper'],
  },
  // Liquitex Heavy Body: tubes (59ml, 138ml) and 946ml jars.
  liquitex: { otherwise: ['tube', 'jar'] },
  // Humbrol: the acrylics are 14ml dropper bottles and the acrylic aerosols are spray cans. The
  // enamels (tinlets) are a different product and are not in the catalogue.
  humbrol: { ranges: [[/Aerosol Sprays/i, ['spray']]], otherwise: ['dropper'] },
  // AK Interactive: dropper bottles, except the Naval range (screw-top bottle). Real Colors is
  // a separate brand here and is not covered.
  ak: { ranges: [[/^Naval$/i, ['screw-top bottle']]], otherwise: ['dropper'] },
  // Mr Hobby: sprays are spray cans, the bottled paints are jars.
  'mr-hobby': { ranges: [[/Spray$/i, ['spray']]], otherwise: ['jar'] },
  // Revell Email Color: 14ml enamel tinlets, every range.
  revell: { otherwise: ['tin'] },
  // Reaper Master Series: 1/2oz (14.78ml) dropper bottles, wash and primer included.
  reaper: { otherwise: ['dropper'] },
  // AMMO by Mig: acrylics are 17ml dropper bottles, washes have a screw top, primers a flip top.
  ammo: {
    ranges: [
      [/^Washes$/i, ['screw-top bottle']],
      [/^Primers$/i, ['flip-top bottle']],
    ],
    otherwise: ['dropper'],
  },
  // Mission Models: 1oz flip-top bottles.
  'mission-models': { otherwise: ['flip-top bottle'] },
  // Pro Acryl (Monument Hobbies): 22ml bottles with a dropper/twist cap, washes and primer too.
  'pro-acryl': { otherwise: ['dropper'] },
  // Green Stuff World: 17ml dropper bottles in every range.
  'green-stuff-world': { otherwise: ['dropper'] },
  // Foundry: 20ml paint pots.
  foundry: { otherwise: ['pot'] },
  // Two Thin Coats: 15ml bottles with a nozzle and agitator ball.
  'two-thin-coats': { otherwise: ['dropper'] },
  // AK Real Colors: the bottled lacquers are dropper bottles (AK's Real Colors dossier). The RC
  // Markers (RCM codes) are separate products and are not in the catalogue.
  'ak-real-colors': { otherwise: ['dropper'] },
  // Mr Paint: screw-top bottles, every range.
  'mr-paint': { otherwise: ['screw-top bottle'] },
}

export function inferContainers({ brand, range }: Input): Container[] {
  const rules = RULES[brand]
  if (!rules) return []
  for (const [re, containers] of rules.ranges ?? []) if (range && re.test(range)) return [...containers]
  return [...rules.otherwise]
}