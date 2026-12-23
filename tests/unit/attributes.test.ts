import { describe, expect, it } from 'vitest'

import { attributeLabel, FINISHES, inferAttributes, PAINT_TYPES, toFinish, toPaintType } from '@/lib/attributes'

const infer = (brand: string, range: string | null, name: string, code: string | null = null) =>
  inferAttributes({ brand, range, name, code })

describe('type', () => {
  it('comes from the range', () => {
    expect(infer('citadel', 'Shade', 'Agrax Earthshade').type).toBe('wash')
    expect(infer('citadel', 'Contrast', 'Blood Angels Red').type).toBe('contrast')
    expect(infer('citadel', 'Glaze', 'Waywatcher Green').type).toBe('glaze')
    expect(infer('citadel', 'Technical', 'Nihilakh Oxide').type).toBe('effect')
    expect(infer('citadel', 'Spray', 'Chaos Black').type).toBe('primer')
    expect(infer('army-painter', 'Speedpaint Set 2.0', 'Grim Black').type).toBe('contrast')
    expect(infer('army-painter', 'Warpaints Tone', 'Dark Tone', 'WP1136').type).toBe('wash')
    expect(infer('vallejo', 'Xpress Color', 'Plague Brown', '72.402').type).toBe('contrast')
    expect(infer('vallejo', 'Weathering FX', 'Rust', '73.820').type).toBe('effect')
    expect(infer('scale75', 'Inktensity Range', 'Red Ink').type).toBe('ink')
  })

  it('falls back to the name, then to paint', () => {
    expect(infer('ak', 'Ink (3rd Gen)', 'Black Ink', 'AK11220').type).toBe('ink')
    expect(infer('green-stuff-world', 'Dipping Inks', 'Acid Green Dip').type).toBe('ink')
    expect(infer('mr-hobby', 'Mr Clear Color GX', 'Clear Red', 'GX101').type).toBe('glaze')
    expect(infer('ak-real-colors', 'Real Colors - Clear', 'Clear Orange', 'RC505').type).toBe('glaze')
    expect(infer('army-painter', 'D&D Undead Set', 'Grave Wash').type).toBe('wash')
    expect(infer('tamiya', 'Acrylics Mini Gloss', 'Clear red', 'X-27').type).toBe('glaze')
    expect(infer('liquitex', 'Liquitex Heavy Body Acrylix', 'Ultramarine Blue Green Shade', '380').type).toBe('paint')
    expect(infer('vallejo', 'Model Color', 'Skin Tone', '70.815').type).toBe('paint')
    expect(infer('citadel', 'Base', 'Mephiston Red').type).toBe('paint')
    expect(infer('citadel', 'Dry', 'Praxeti White').type).toBe('paint')
  })
})

describe('finish', () => {
  it('reads the types and finishes of the newer miniature and craft brands from their ranges', () => {
    expect(infer('warcolours', 'Transparent paints', 'Black').type).toBe('glaze')
    expect(infer('warcolours', 'Glazing paints', 'Black').type).toBe('glaze')
    expect(infer('warcolours', 'Paints for undercoating', 'Black').type).toBe('primer')
    expect(infer('warcolours', 'Inks for Shading and Glazing', 'Black').type).toBe('ink')
    expect(infer('warcolours', 'Metallic paints', 'Silver').finish).toBe('metallic')
    expect(infer('p3', 'Privateer Press Formula P3 Wash', 'Brown Ink')).toEqual({ type: 'wash', finish: null })
    // Pure pigments are powders, so only match their own kind; Army Painter's "Pigments" are paints.
    expect(infer('kimera-kolors', 'Kimera Kolors Pure Pigments', 'Carbon Black').type).toBe('effect')
    expect(infer('folkart', 'Pure Artist Pigment', 'Alizarin Crimson').type).toBe('effect')
    expect(infer('army-painter', "D&D Nolzur's Marvelous Pigments", 'Fair Skin')).toEqual({ type: 'paint', finish: 'matt' })
    expect(infer('folkart', 'Shiny', 'Apple Orchard').finish).toBe('gloss')
    expect(infer('folkart', 'Acrylic Colors', 'Adrift').finish).toBeNull()
    expect(infer('folkart', 'Multi-Surface Pearl Acrylics', 'Pearl Pink').finish).toBe('metallic')
    expect(infer('folkart', 'Multi-Surface Glitter Acrylics', 'Silver Glitter').finish).toBe('metallic')
    expect(infer('apple-barrel', 'Gloss', 'Black').finish).toBe('gloss')
    expect(infer('apple-barrel', 'Multi-Surface Satin Acrylic Paints', 'Acapulco').finish).toBe('satin')
  })

  it('reads Revell finishes from the range, silk being satin', () => {
    const revell = (range: string, name: string) => infer('revell', range, name, null)
    expect(revell('Email Color - Matt', 'Africa Brown')).toEqual({ type: 'paint', finish: 'matt' })
    expect(revell('Email Color - Silk', 'Dark Blue')).toEqual({ type: 'paint', finish: 'satin' })
    expect(revell('Email Color - Gloss', 'Emerald Green')).toEqual({ type: 'paint', finish: 'gloss' })
    expect(revell('Email Color - Metallic', 'Copper')).toEqual({ type: 'paint', finish: 'metallic' })
    expect(revell('Email Color - Gloss', 'Clear Blue')).toEqual({ type: 'glaze', finish: 'gloss' })
    // Silk is only a finish in Revell's ranges.
    expect(infer('vallejo', 'Model Color', 'Silk Purple', '70.001').finish).toBe('matt')
  })

  it('reads Tamiya codes', () => {
    expect(infer('tamiya', 'Acrylics Mini Flat', 'Olive green', 'XF-58').finish).toBe('matt')
    expect(infer('tamiya', 'Acrylics Mini Gloss', 'Black', 'X-1').finish).toBe('gloss')
    expect(infer('tamiya', 'Tamiya Spray', 'Blue', 'TS-15').finish).toBe('gloss')
    expect(infer('tamiya', 'Tamiya Spray', 'Semi gloss black', 'TS-29').finish).toBe('satin')
    expect(infer('tamiya', 'Lacquer Paint', 'Flat black', 'LP-3').finish).toBe('matt')
  })

  it('reads ranges and names', () => {
    expect(infer('humbrol', 'Humbrol Acrylics - Satin', 'Black', '85').finish).toBe('satin')
    expect(infer('humbrol', 'Humbrol Acrylics - Metallics', 'Aluminium', '56').finish).toBe('metallic')
    expect(infer('vallejo', 'Metal Color', 'Aluminium', '77.701').finish).toBe('metallic')
    expect(infer('army-painter', 'Warpaints Fanatic', 'Greedy Gold').finish).toBe('metallic')
  })

  it('knows Citadel metallics whose names give no hint', () => {
    expect(infer('citadel', 'Base', 'Leadbelcher').finish).toBe('metallic')
    expect(infer('citadel', 'Base', 'Retributor Armour').finish).toBe('metallic')
    expect(infer('citadel', 'Layer', 'Runefang Steel').finish).toBe('metallic')
  })

  it('does not call a colour metallic just for a metal word', () => {
    expect(infer('vallejo', 'Game Color', 'Bronze Brown', '72.036').finish).toBe('matt')
    expect(infer('vallejo', 'Model Air', 'Steel Grey', '71.072').finish).toBe('matt')
    expect(infer('liquitex', 'Liquitex Heavy Body Acrylix', 'Chromium Oxide Green', '166').finish).toBe('satin')
    expect(infer('vallejo', 'Liquid Gold', 'Green Gold', '70.792').finish).toBe('metallic')
    expect(infer('citadel', 'Base', 'Steel Legion Drab').finish).toBe('matt')
    expect(infer('citadel', 'Layer', 'Bronzed Flesh').finish).toBe('matt')
    expect(infer('vallejo', 'Model Color', 'Golden Yellow', '70.948').finish).toBe('matt')
    expect(infer('citadel', 'Base', 'Ironjawz Yellow').finish).toBe('matt')
  })

  it('uses brand defaults for standard paints only', () => {
    expect(infer('ak', 'Standard (3rd Gen)', 'Dark Rust', 'AK11112').finish).toBe('matt')
    expect(infer('reaper', 'Master Series Paints Core Colors', 'Blood Red', '9003').finish).toBe('matt')
    expect(infer('mr-paint', 'Mr Paint - Car', 'Rosso Corsa', 'MRP-C001').finish).toBe('gloss')
    expect(infer('mr-hobby', 'Mr Color', 'Red', 'C3').finish).toBeNull()
    expect(infer('citadel', 'Layer', 'Evil Sunz Scarlet').finish).toBe('matt')
    expect(infer('citadel', 'Shade', 'Nuln Oil').finish).toBeNull()
    expect(infer('liquitex', 'Liquitex Heavy Body Acrylix', 'Burnt Umber', '128').finish).toBe('satin')
  })
})

describe('type edges', () => {
  it('reads both spellings of Instant Colours and a singular Ink range', () => {
    expect(infer('x', 'Instant Colours', 'Foo').type).toBe('contrast')
    expect(infer('x', 'Instant Colors', 'Foo').type).toBe('contrast')
    expect(infer('x', 'Ink', 'Black').type).toBe('ink')
    expect(infer('x', 'Inks', 'Black').type).toBe('ink')
  })

  it('treats a name as a wash only when it ends in "wash"', () => {
    expect(infer('x', null, 'Grave Wash').type).toBe('wash')
    expect(infer('x', null, 'Wash Black').type).toBe('paint')
    expect(infer('x', null, 'Washed Grey').type).toBe('paint')
  })

  it('treats a name as a clear tint only for "Clear <colour>" or a trailing "Clear"', () => {
    expect(infer('x', null, 'Clear Red').type).toBe('glaze')
    expect(infer('x', null, 'Crystal Clear').type).toBe('glaze')
    expect(infer('x', null, 'Crystal Clear Blue').type).toBe('paint')
    expect(infer('x', null, 'Clear coat').type).toBe('paint')
    expect(infer('x', null, 'Clearwater Blue').type).toBe('paint')
  })

  it('treats only the exact Citadel "Spray" range as a primer', () => {
    expect(infer('citadel', 'Spray Paint', 'Chaos Black').type).toBe('paint')
    expect(infer('citadel', 'Aerosol Spray', 'Chaos Black').type).toBe('paint')
    expect(infer('vallejo', 'Spray', 'Chaos Black').type).toBe('paint')
  })
})

describe('finish edges', () => {
  it.each([
    'metallic', 'metal', 'silver', 'gold', 'bronze', 'copper', 'brass', 'steel', 'iron', 'chrome', 'chromium',
    'aluminium', 'aluminum', 'gunmetal', 'pewter', 'platinum', 'mithril', 'electrum', 'alloy', 'tin', 'nickel',
    'iridescent', 'pearl',
  ])('calls a name with "%s" metallic', (word) => {
    expect(infer('vallejo', 'Model Color', `Bright ${word} Tone`).finish).toBe('metallic')
  })

  it.each([
    'Steel Legion', 'Steel Blue', 'Steel Grey', 'Steel Gray', 'Bronze Green', 'Bronze Brown', 'Bronze Yellow',
    'Bronze Flesh', 'Bronzed Flesh', 'Copper Brown', 'Gold Brown', 'Gold Yellow', 'Green Gold', 'Silver Grey',
    'Iron Oxide', 'Chromium Oxide', 'Pearl Skin', 'Pearl White', 'Pearl Grey', 'Pearl Gray', 'Titanium White', 'Zinc White',
  ])('does not call "%s" metallic', (name) => {
    expect(infer('vallejo', 'Model Color', name).finish).toBe('matt')
  })

  it('keeps Citadel metallic names to Citadel', () => {
    expect(infer('vallejo', 'Model Color', 'Boltgun').finish).toBe('matt')
    expect(infer('mr-hobby', 'Mr Color', 'Leadbelcher').finish).toBeNull()
  })

  it('reads semi gloss with or without a separator, and gloss', () => {
    expect(infer('vallejo', 'Model Color', 'Semigloss Black').finish).toBe('satin')
    expect(infer('vallejo', 'Model Color', 'Semi-gloss Black').finish).toBe('satin')
    expect(infer('vallejo', 'Model Color', 'Semi gloss Black').finish).toBe('satin')
    expect(infer('vallejo', 'Model Color', 'Gloss Black').finish).toBe('gloss')
    expect(infer('vallejo', 'Model Color', 'Glossy Black').finish).toBe('matt')
  })

  it('looks at the name and the range as separate words', () => {
    expect(infer('vallejo', 'Gloss', 'Super').finish).toBe('gloss')
  })

  it('reads the XF, X and TS prefixes of Tamiya codes', () => {
    expect(infer('tamiya', 'Acrylics', 'Olive', 'XF-58').finish).toBe('matt')
    expect(infer('tamiya', 'Acrylics', 'Red', 'X-7').finish).toBe('gloss')
    expect(infer('tamiya', 'Spray', 'Red', 'TS-49').finish).toBe('gloss')
    expect(infer('tamiya', 'Spray', 'Red', 'ts-49').finish).toBe('gloss')
  })

  it('reads Tamiya codes only for Tamiya and only at the start', () => {
    expect(infer('tamiya', 'Aircraft Spray', 'Grey', 'AS-12').finish).toBe('matt')
    for (const code of ['XF-1', 'X-1', 'TS-1', 'AS-1']) {
      expect(infer('mr-hobby', 'Mr Color', 'Red', code).finish).toBeNull()
    }
    for (const code of ['ZXF-1', 'ZX-1', 'ZTS-1', 'ZAS-1']) {
      expect(infer('tamiya', 'Acrylics', 'Red', code).finish).toBeNull()
    }
  })

  it.each([
    'citadel', 'army-painter', 'vallejo', 'scale75', 'ak', 'ak-real-colors', 'ammo', 'mission-models', 'pro-acryl',
    'reaper', 'green-stuff-world', 'foundry', 'two-thin-coats', 'tone-pro',
    'warcolours', 'p3', 'coat-d-arms', 'kimera-kolors',
  ])('treats a standard %s paint as matt', (brand) => {
    expect(inferAttributes({ brand, range: 'Standard', name: 'Plain Red', code: null })).toEqual({ type: 'paint', finish: 'matt' })
  })

  it('treats a Citadel spray primer as matt but a wash as unknown', () => {
    expect(infer('citadel', 'Spray', 'Chaos Black')).toEqual({ type: 'primer', finish: 'matt' })
    expect(infer('citadel', 'Shade', 'Nuln Oil')).toEqual({ type: 'wash', finish: null })
  })
})
describe('attributeLabel', () => {
  it('capitalises a value and names a missing one Unknown', () => {
    expect(attributeLabel('metallic')).toBe('Metallic')
    expect(attributeLabel(null)).toBe('Unknown')
    expect(attributeLabel('')).toBe('Unknown')
  })
})

/**
 * These replaced `as never` casts at the submission and review forms, which disabled checking
 * altogether. The forms hold these fields as plain strings with "" for "not set".
 */
describe('toPaintType and toFinish', () => {
  it('keeps every value the schema accepts', () => {
    for (const t of PAINT_TYPES) expect(toPaintType(t)).toBe(t)
    for (const f of FINISHES) expect(toFinish(f)).toBe(f)
  })

  it('reads "not set" as null', () => {
    expect(toPaintType('')).toBeNull()
    expect(toFinish('')).toBeNull()
  })

  it('reads anything unrecognised as null, rather than passing it on', () => {
    expect(toPaintType('bogus')).toBeNull()
    expect(toPaintType('Paint')).toBeNull() // the values are lower case
    expect(toFinish('shiny')).toBeNull()
    expect(toFinish('METALLIC')).toBeNull()
  })

  it('does not treat an inherited property name as a value', () => {
    expect(toPaintType('toString')).toBeNull()
    expect(toFinish('constructor')).toBeNull()
  })
})