import { describe, expect, it } from 'vitest'

import { checkCollection } from '@/lib/collection-check'
import { withLab } from '@/lib/colour/match'

const paint = (id: string, hex: string, extra: { brand?: string; type?: string | null; finish?: string | null } = {}) => ({
  ...withLab({ id, brand: extra.brand ?? 'a', range: null, name: id, code: null, hex, type: extra.type ?? 'paint', finish: extra.finish ?? 'matt' }),
  brandName: extra.brand ?? 'A',
})

describe('checkCollection', () => {
  it('marks owned paints', () => {
    const red = paint('red', '#cc2222')
    expect(checkCollection([red], [red])).toEqual({ red: { owned: true } })
  })

  it('lists the closest owned stand-ins, closest first, from any brand', () => {
    const red = paint('red', '#cc2222')
    const nearRed = paint('near-red', '#cd2423', { brand: 'b' })
    const sameBrand = paint('same-brand', '#c82525')
    const blue = paint('blue', '#2233cc')
    const check = checkCollection([red], [blue, sameBrand, nearRed])
    expect(check.red).toMatchObject({ owned: false })
    const ids = check.red!.owned ? [] : check.red!.standIns.map((s) => s.id)
    expect(ids).toEqual(['near-red', 'same-brand'])
  })

  it('leaves out incompatible types and finishes', () => {
    const red = paint('red', '#cc2222')
    const redWash = paint('red-wash', '#cc2222', { type: 'wash', finish: null })
    const redMetal = paint('red-metal', '#cc2222', { finish: 'metallic' })
    expect(checkCollection([red], [redWash, redMetal])).toEqual({ red: { owned: false, standIns: [] } })
  })

  it('shows a paint listed under two ids once', () => {
    const grey = paint('grey', '#808080')
    const a = { ...paint('m485-air', '#818181', { brand: 'b' }), name: 'M-485 Light Grey' }
    const b = { ...paint('m485-wwii', '#818181', { brand: 'b' }), name: 'M-485 Light Grey' }
    const check = checkCollection([grey], [a, b])
    expect(check.grey!.owned ? [] : check.grey!.standIns.map((s) => s.id)).toEqual(['m485-air'])
  })

  it('keeps at most three stand-ins and nothing beyond a close match', () => {
    const grey = paint('grey', '#808080')
    const owned = ['#818181', '#828282', '#7f7f7f', '#838383', '#202020'].map((h, i) => paint(`g${i}`, h))
    const check = checkCollection([grey, grey], owned)
    expect(Object.keys(check)).toEqual(['grey'])
    const standIns = check.grey!.owned ? [] : check.grey!.standIns
    expect(standIns).toHaveLength(3)
    expect(standIns.every((s) => s.distance <= 8)).toBe(true)
  })
})

describe('checkCollection ties', () => {
  it('orders stand-ins at the same distance by id', () => {
    const grey = paint('grey', '#808080')
    const owned = [
      { ...paint('z-grey', '#818181', { brand: 'b' }), name: 'Zed' },
      { ...paint('a-grey', '#818181', { brand: 'c' }), name: 'Aye' },
    ]
    const check = checkCollection([grey], owned)
    expect(check.grey!.owned ? [] : check.grey!.standIns.map((s) => s.id)).toEqual(['a-grey', 'z-grey'])
  })

  it('shows the same name once even when the case differs', () => {
    const grey = paint('grey', '#808080')
    const a = { ...paint('one', '#818181', { brand: 'b' }), name: 'Light Grey' }
    const b = { ...paint('two', '#818181', { brand: 'b' }), name: 'LIGHT GREY' }
    const check = checkCollection([grey], [a, b])
    expect(check.grey!.owned ? [] : check.grey!.standIns.map((s) => s.id)).toEqual(['one'])
  })

  it('shows the same name from different brands separately', () => {
    const grey = paint('grey', '#808080')
    const a = { ...paint('one', '#818181', { brand: 'b' }), name: 'Light Grey' }
    const b = { ...paint('two', '#818181', { brand: 'c' }), name: 'Light Grey' }
    const check = checkCollection([grey], [a, b])
    expect(check.grey!.owned ? [] : check.grey!.standIns.map((s) => s.id)).toEqual(['one', 'two'])
  })

  it('checks a repeated paint once, whether owned or not', () => {
    const red = paint('red', '#cc2222')
    const grey = paint('grey', '#808080')
    expect(checkCollection([red, grey, red, grey], [red])).toEqual({ red: { owned: true }, grey: { owned: false, standIns: [] } })
  })
})