import { describe, expect, it } from 'vitest'

import { hexToHsv, hsvToHex, hsvToRgb, wheelAt, wheelPoint } from '@/lib/colour/wheel'

describe('hsvToRgb and hsvToHex', () => {
  it('turns the primary and secondary hues into their colours', () => {
    const hue = (h: number) => hsvToHex({ h, s: 1, v: 1 })
    expect([0, 60, 120, 180, 240, 300].map(hue)).toEqual(['#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff'])
  })

  it('gives white with no saturation, black with no brightness, and greys between', () => {
    expect(hsvToHex({ h: 200, s: 0, v: 1 })).toBe('#ffffff')
    expect(hsvToHex({ h: 200, s: 1, v: 0 })).toBe('#000000')
    expect(hsvToRgb({ h: 0, s: 0, v: 0.5 })).toEqual({ r: 128, g: 128, b: 128 })
  })

  it('pads each channel to two digits', () => {
    expect(hsvToHex({ h: 0, s: 1, v: 5 / 255 })).toBe('#050000')
  })
})

describe('hexToHsv', () => {
  it('reads the hue from whichever channel is largest', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hexToHsv('#00ff00')).toEqual({ h: 120, s: 1, v: 1 })
    expect(hexToHsv('#0000ff')).toEqual({ h: 240, s: 1, v: 1 })
  })

  it('keeps hue positive when red is largest and blue exceeds green', () => {
    expect(hexToHsv('#ff0080').h).toBeCloseTo(329.88, 1)
  })

  it('gives no hue or saturation to greys, and none to black', () => {
    expect(hexToHsv('#808080')).toEqual({ h: 0, s: 0, v: 128 / 255 })
    expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 })
  })

  it('accepts short and upper case hex', () => {
    expect(hexToHsv('#F00')).toEqual({ h: 0, s: 1, v: 1 })
  })

  it('round-trips through hex', () => {
    for (const hex of ['#9a1115', '#02134e', '#c8b273', '#7f7f80', '#ffffff']) expect(hsvToHex(hexToHsv(hex))).toBe(hex)
  })
})

describe('wheelAt and wheelPoint', () => {
  it('has hue 0 at the right and turning clockwise on screen (y down)', () => {
    expect(wheelAt(10, 0, 10)).toEqual({ h: 0, s: 1, inside: true })
    expect(wheelAt(0, 10, 10)).toEqual({ h: 90, s: 1, inside: true })
    expect(wheelAt(-10, 0, 10).h).toBe(180)
    expect(wheelAt(0, -10, 10).h).toBe(270)
  })

  it('has saturation growing from the centre, and clamps outside the wheel', () => {
    expect(wheelAt(0, 0, 10).s).toBe(0)
    expect(wheelAt(5, 0, 10)).toEqual({ h: 0, s: 0.5, inside: true })
    expect(wheelAt(20, 0, 10)).toEqual({ h: 0, s: 1, inside: false })
  })

  it('places a hue and saturation back where wheelAt finds them', () => {
    const { dx, dy } = wheelPoint(210, 0.6, 100)
    const back = wheelAt(dx, dy, 100)
    expect(back.h).toBeCloseTo(210, 6)
    expect(back.s).toBeCloseTo(0.6, 6)
    expect(wheelPoint(0, 0, 100)).toEqual({ dx: 0, dy: 0 })
  })
})
