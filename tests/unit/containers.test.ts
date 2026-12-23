import { describe, expect, it } from 'vitest'

import { containersLabel, inferContainers } from '@/lib/containers'

describe('inferContainers', () => {
  it('knows Citadel pots and sprays', () => {
    expect(inferContainers({ brand: 'citadel', range: 'Base' })).toEqual(['pot'])
    expect(inferContainers({ brand: 'citadel', range: 'Contrast' })).toEqual(['pot'])
    expect(inferContainers({ brand: 'citadel', range: 'Air' })).toEqual(['pot'])
    expect(inferContainers({ brand: 'citadel', range: 'Spray' })).toEqual(['spray'])
    expect(inferContainers({ brand: 'citadel', range: null })).toEqual(['pot'])
  })

  it('knows Warhammer Tone Pro pots', () => {
    expect(inferContainers({ brand: 'tone-pro', range: 'Ultramar Blue' })).toEqual(['pot'])
  })

  it('knows Army Painter droppers, primer sprays and Quickshade tins', () => {
    for (const range of ['Warpaints Fanatic', 'Warpaints Air', 'Speedpaint Set', 'Warpaints Tone', 'Warpaints Fanatic Wash', 'D&D Undead Set', 'Metallic Colours Paint Set', 'D&D Nolzur\'s Marvelous Pigments Primer']) {
      expect(inferContainers({ brand: 'army-painter', range })).toEqual(['dropper'])
    }
    expect(inferContainers({ brand: 'army-painter', range: 'Warpaints Primer' })).toEqual(['spray'])
    expect(inferContainers({ brand: 'army-painter', range: 'Quickshade Washes Set' })).toEqual(['tin'])
  })

  it('knows Revell enamel tinlets', () => {
    expect(inferContainers({ brand: 'revell', range: 'Email Color - Matt' })).toEqual(['tin'])
    expect(inferContainers({ brand: 'revell', range: null })).toEqual(['tin'])
  })

  it('knows Tamiya sprays and jars', () => {
    expect(inferContainers({ brand: 'tamiya', range: 'Tamiya Spray' })).toEqual(['spray'])
    expect(inferContainers({ brand: 'tamiya', range: 'Aircraft Spray' })).toEqual(['spray'])
    expect(inferContainers({ brand: 'tamiya', range: 'Acrylics Mini Flat' })).toEqual(['jar'])
    expect(inferContainers({ brand: 'tamiya', range: 'Lacquer Paint' })).toEqual(['jar'])
  })

  it('knows Vallejo droppers, flip-top and screw-top bottles, and sprays', () => {
    for (const range of ['Model Color', 'Model Air', 'Game Color', 'Game Air', 'Panzer Aces', 'Xpress Color', 'Surface Primer', 'Metal Color', 'Nocturna Models', 'Game Color Special FX', 'Game Color Wash']) {
      expect(inferContainers({ brand: 'vallejo', range })).toEqual(['dropper'])
    }
    expect(inferContainers({ brand: 'vallejo', range: 'Hobby Paint' })).toEqual(['spray'])
    for (const range of ['Premium Airbrush Color', 'Arte Deco', 'Arte Deco Colores Fluoresecents', 'Wash FX']) {
      expect(inferContainers({ brand: 'vallejo', range })).toEqual(['flip-top bottle'])
    }
    for (const range of ['Liquid Gold', 'Weathering FX']) {
      expect(inferContainers({ brand: 'vallejo', range })).toEqual(['screw-top bottle'])
    }
  })

  it('knows Scale75 droppers, tubes, screw-top bottles and sprays', () => {
    for (const range of ['Scale Color Range', 'Warfront Range', 'Inktensity Range', 'FX Range']) {
      expect(inferContainers({ brand: 'scale75', range })).toEqual(['dropper'])
    }
    expect(inferContainers({ brand: 'scale75', range: 'Artist Range' })).toEqual(['tube'])
    expect(inferContainers({ brand: 'scale75', range: 'Soil Works' })).toEqual(['screw-top bottle'])
    expect(inferContainers({ brand: 'scale75', range: 'Primers' })).toEqual(['spray'])
  })

  it('lists more than one format for Liquitex', () => {
    expect(inferContainers({ brand: 'liquitex', range: 'Liquitex Heavy Body Acrylix' })).toEqual(['tube', 'jar'])
  })

  it('knows Humbrol acrylic droppers and aerosol sprays', () => {
    expect(inferContainers({ brand: 'humbrol', range: 'Humbrol Acrylics - Matt' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'humbrol', range: 'Humbrol Acrylics - Metallics' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'humbrol', range: 'Humbrol Aerosol Sprays - Satin' })).toEqual(['spray'])
  })

  it('knows AK droppers and the Naval screw-top bottle, not Real Colors', () => {
    for (const range of ['Standard (3rd Gen)', 'Primer (3rd Gen)', 'AFV', 'General', 'Air', 'Figures']) {
      expect(inferContainers({ brand: 'ak', range })).toEqual(['dropper'])
    }
    expect(inferContainers({ brand: 'ak', range: 'Naval' })).toEqual(['screw-top bottle'])
    expect(inferContainers({ brand: 'ak-real-colors', range: 'Real Colors - Air' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'ak-real-colors', range: 'Real Colors - Clear' })).toEqual(['dropper'])
  })

  it('knows Mr Hobby sprays and jars', () => {
    expect(inferContainers({ brand: 'mr-hobby', range: 'Mr Color Spray' })).toEqual(['spray'])
    expect(inferContainers({ brand: 'mr-hobby', range: 'Gundam Color Spray' })).toEqual(['spray'])
    expect(inferContainers({ brand: 'mr-hobby', range: 'Mr Color' })).toEqual(['jar'])
    expect(inferContainers({ brand: 'mr-hobby', range: 'Aqueous Hobby Color' })).toEqual(['jar'])
  })

  it('knows the other bottle brands', () => {
    expect(inferContainers({ brand: 'reaper', range: 'Master Series Paints Core Colors Wash' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'reaper', range: 'Master Series Paints Core Colors Primer' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'ammo', range: 'Acrylics' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'ammo', range: 'Washes' })).toEqual(['screw-top bottle'])
    expect(inferContainers({ brand: 'ammo', range: 'Primers' })).toEqual(['flip-top bottle'])
    expect(inferContainers({ brand: 'mission-models', range: 'Mission Models Primer' })).toEqual(['flip-top bottle'])
    expect(inferContainers({ brand: 'pro-acryl', range: 'Monument Pro Acrylic Wash' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'green-stuff-world', range: 'Chameleon Colorshift Metallic' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'green-stuff-world', range: 'Matt Surface' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'two-thin-coats', range: 'Wave 1' })).toEqual(['dropper'])
    expect(inferContainers({ brand: 'foundry', range: 'Foundry Paint System' })).toEqual(['pot'])
  })

  it('knows Mr Paint screw-top bottles', () => {
    for (const range of ['Mr Paint', 'Mr Paint - Aqua Colors', 'Mr Paint - Car']) {
      expect(inferContainers({ brand: 'mr-paint', range })).toEqual(['screw-top bottle'])
    }
  })

  it('leaves brands not covered empty', () => {
    expect(inferContainers({ brand: 'unknown', range: null })).toEqual([])
  })
})
describe('containersLabel', () => {
  it('lists every format in plain words', () => {
    expect(containersLabel(['dropper'])).toBe('Dropper bottle')
    expect(containersLabel(['spray', 'pot'])).toBe('Spray can, Pot')
    expect(containersLabel([])).toBe('')
    expect(containersLabel(['crate', 'tin'])).toBe('Tin')
    expect(containersLabel(['flip-top bottle', 'screw-top bottle'])).toBe('Flip-top bottle, Screw-top bottle')
  })
})

describe('containersLabel names', () => {
  it('has a label for every format', () => {
    expect(containersLabel(['pot'])).toBe('Pot')
    expect(containersLabel(['marker'])).toBe('Marker')
    expect(containersLabel(['jar'])).toBe('Jar')
    expect(containersLabel(['tube'])).toBe('Tube')
    expect(containersLabel(['spray'])).toBe('Spray can')
  })
})

describe('inferContainers range anchors', () => {
  const dropper = ['dropper']
  it.each([
    ['citadel', 'Spray Paint', ['pot']],
    ['citadel', 'Aerosol Spray', ['pot']],
    ['army-painter', 'Warpaints Primer Set', dropper],
    ['army-painter', 'Army Warpaints Primer', dropper],
    ['army-painter', 'Not Quickshade', dropper],
    ['army-painter', 'Quickshade', ['tin']],
    ['tamiya', 'Spray Paint Set', ['jar']],
    ['vallejo', 'Hobby Paint Set', dropper],
    ['vallejo', 'Vallejo Hobby Paint', dropper],
    ['vallejo', 'Old Arte Deco', dropper],
    ['vallejo', 'Old Wash FX', dropper],
    ['vallejo', 'Liquid Gold Set', dropper],
    ['vallejo', 'Not Liquid Gold', dropper],
    ['vallejo', 'Weathering FX Set', dropper],
    ['vallejo', 'Game Color Weathering FX', dropper],
    ['scale75', 'Artist Range Two', dropper],
    ['scale75', 'Big Artist Range', dropper],
    ['scale75', 'Soil Works Extra', dropper],
    ['scale75', 'Old Soil Works', dropper],
    ['scale75', 'Primers Extra', dropper],
    ['scale75', 'Super Primers', dropper],
    ['ak', 'Naval Set', dropper],
    ['ak', 'Not Naval', dropper],
    ['mr-hobby', 'Spray Paint', ['jar']],
    ['ammo', 'Washes Set', dropper],
    ['ammo', 'Old Washes', dropper],
    ['ammo', 'Primers Set', dropper],
    ['ammo', 'Old Primers', dropper],
  ])('%s range "%s"', (brand, range, expected) => {
    expect(inferContainers({ brand, range })).toEqual(expected)
  })

  it('ignores a missing range when rules exist', () => {
    expect(inferContainers({ brand: 'vallejo', range: null })).toEqual(['dropper'])
  })
})