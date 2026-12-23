import { describe, expect, it } from 'vitest'

import { cleanName, exclusionReason } from '@/lib/data-quality'

describe('exclusionReason', () => {
  it('keeps ordinary paints', () => {
    expect(exclusionReason('Mephiston Red', '#9A1115')).toBeNull()
    expect(exclusionReason('White Scar', '#FFFFFF')).toBeNull()
    expect(exclusionReason('Ultra Branco', '#FFFFFF')).toBeNull()
    expect(exclusionReason('Ulthuan Grey', '#C7E0D9')).toBeNull()
    expect(exclusionReason('Clear red', '#E60012')).toBeNull()
  })

  it('treats "medium" as a shade when it describes a colour', () => {
    expect(exclusionReason('Medium Blue', '#16416C')).toBeNull()
    expect(exclusionReason('Medium Magenta', '#B0306A')).toBeNull()
    expect(exclusionReason('Cadmium-free Red Medium', '#C8202A')).toBeNull()
    expect(exclusionReason('Medium sea grey', '#7D7B7C')).toBeNull()
  })

  it('leaves out products with no colour', () => {
    expect(exclusionReason('Contrast Medium', '#F9F9F9')).toBe('not-a-colour')
    expect(exclusionReason('Warpaints Mixing Medium', '#EFEFEF')).toBe('not-a-colour')
    expect(exclusionReason('Gloss Varnish', '#F7F7F7')).toBe('not-a-colour')
    expect(exclusionReason('Acrylic thinner', '#FFFFFF')).toBe('not-a-colour')
    expect(exclusionReason("'Ardcoat", '#F9F9F9')).toBe('not-a-colour')
    expect(exclusionReason('Semi-gloss clear', '#FFFFFF')).toBe('not-a-colour')
    expect(exclusionReason('Flat base', '#FFFFFF')).toBe('not-a-colour')
  })

  it('leaves out near-white colours whose names say otherwise', () => {
    expect(exclusionReason('Burnt Umber', '#F1F1F1')).toBe('colour-looks-wrong')
    expect(exclusionReason('Pure blue', '#FFFFFF')).toBe('colour-looks-wrong')
    expect(exclusionReason('Medium sea gray 2 (RAF)', '#FFFFFF')).toBe('colour-looks-wrong')
  })

  it('allows pale colours with pale names', () => {
    expect(exclusionReason('Pale Grey', '#F0F0F0')).toBeNull()
    expect(exclusionReason('Ivory', '#F5F4EE')).toBeNull()
  })

  it('keeps known whites whose names do not say white', () => {
    expect(exclusionReason('Blackstone Void 5', '#FFFFFF')).toBeNull()
    expect(exclusionReason('Blackstone Void 3', '#FFFFFF')).toBe('colour-looks-wrong')
  })
})

describe('cleanName', () => {
  it('drops trademark signs', () => {
    expect(cleanName('Gloss™')).toBe('Gloss')
    expect(cleanName('Pure™ Artist Pigment')).toBe('Pure Artist Pigment')
    expect(cleanName('Acrylic®')).toBe('Acrylic')
  })

  it('drops markup and image extensions', () => {
    expect(cleanName('IJN gray<br>(Kure Arsenal)')).toBe('IJN gray (Kure Arsenal)')
    expect(cleanName('Linoleum deck brown.jpeg')).toBe('Linoleum deck brown')
    expect(cleanName('  Abaddon   Black ')).toBe('Abaddon Black')
    expect(cleanName('A-14 Interior Steel Grey 10ml')).toBe('A-14 Interior Steel Grey')
    expect(cleanName('Olive Drab (17ml)')).toBe('Olive Drab')
  })

  it('decodes HTML escapes', () => {
    expect(cleanName('Marking Blue - Czech &amp; Slovak Insignia')).toBe('Marking Blue - Czech & Slovak Insignia')
    expect(cleanName('Ork &quot;Rust&quot; &#39;Ard')).toBe('Ork "Rust" \'Ard')
  })
})

describe('exclusionReason edges', () => {
  it('only treats a trailing "medium" after a non-colour word as a product', () => {
    expect(exclusionReason('Contrast Medium Grey', '#7D7D7D')).toBeNull()
    expect(exclusionReason('Contrast Medium', '#7D7D7D')).toBe('not-a-colour')
  })

  it('keeps only the exact Blackstone Void 5', () => {
    expect(exclusionReason('Blackstone Void 50', '#FFFFFF')).toBe('colour-looks-wrong')
    expect(exclusionReason('Old Blackstone Void 5', '#FFFFFF')).toBe('colour-looks-wrong')
  })

  it('treats a bare clear or base, and a trimmed name, as no colour', () => {
    expect(exclusionReason('Clear', '#FFFFFF')).toBe('not-a-colour')
    expect(exclusionReason('Base', '#FFFFFF')).toBe('not-a-colour')
    expect(exclusionReason('  Clear  ', '#FFFFFF')).toBe('not-a-colour')
    expect(exclusionReason('Crystal Clear', '#FFFFFF')).toBe('colour-looks-wrong')
  })

  it('reads both spellings of vapour as pale', () => {
    expect(exclusionReason('Vapour', '#F0F0F0')).toBeNull()
    expect(exclusionReason('Vapor', '#F0F0F0')).toBeNull()
  })

  it('treats a colour as pure white from 254 on every channel', () => {
    expect(exclusionReason('Ivory', '#FFFFFF')).toBe('colour-looks-wrong')
    expect(exclusionReason('Ivory', '#FEFEFE')).toBe('colour-looks-wrong')
    expect(exclusionReason('Ivory', '#FDFDFD')).toBeNull()
    expect(exclusionReason('Ivory', '#FFFEFE')).toBe('colour-looks-wrong')
    expect(exclusionReason('Pink', '#FFF0F0')).toBeNull()
  })

  it('treats a colourless near-white as wrong above 232 and under 10 apart', () => {
    expect(exclusionReason('Burnt Umber', '#E9E9E9')).toBe('colour-looks-wrong')
    expect(exclusionReason('Burnt Umber', '#E8E8E8')).toBeNull()
    expect(exclusionReason('Burnt Umber', '#F0F0F9')).toBe('colour-looks-wrong')
    expect(exclusionReason('Burnt Umber', '#F0F0FA')).toBeNull()
    expect(exclusionReason('Burnt Umber', '#808080')).toBeNull()
  })
})

describe('cleanName edges', () => {
  it('turns every <br> form into a space', () => {
    expect(cleanName('A<br />B')).toBe('A B')
    expect(cleanName('A<br/>B')).toBe('A B')
    expect(cleanName('A<BR>B')).toBe('A B')
  })

  it('removes whole tags', () => {
    expect(cleanName('Red <span class="x">Bold</span> Paint')).toBe('Red Bold Paint')
    expect(cleanName('A<>B')).toBe('AB')
  })

  it('decodes every escape to its character', () => {
    expect(cleanName('A &amp; B')).toBe('A & B')
    expect(cleanName('A &apos; B')).toBe("A ' B")
    expect(cleanName('A &lt; B &gt; C')).toBe('A < B > C')
    expect(cleanName('A&nbsp;B')).toBe('A B')
  })

  it('drops image extensions only at the end', () => {
    expect(cleanName('Foo.jpg')).toBe('Foo')
    expect(cleanName('Foo.JPEG')).toBe('Foo')
    expect(cleanName('Foo.png Red')).toBe('Foo.png Red')
  })

  it('drops a bottle size only at the end, with or without spaces', () => {
    expect(cleanName('Grey 10 ml')).toBe('Grey')
    expect(cleanName('Grey10ml')).toBe('Grey')
    expect(cleanName('Grey (10ml)')).toBe('Grey')
    expect(cleanName('10ml Red')).toBe('10ml Red')
    expect(cleanName('Grey 10ml Red')).toBe('Grey 10ml Red')
  })
})