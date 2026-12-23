// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ColourWheelDialog } from '@/components/ColourWheelDialog'

import { expectAccessible } from '../helpers/a11y'

const putImageData = vi.fn()

beforeEach(() => {
  putImageData.mockClear()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData,
  })) as never)
})
afterEach(() => vi.restoreAllMocks())

const wheel = () => screen.getByLabelText(/^Colour wheel/) as HTMLCanvasElement
const hexBox = () => screen.getByRole('textbox', { name: 'Hex colour' }) as HTMLInputElement
const slider = (name: string) => screen.getByRole('slider', { name }) as HTMLInputElement

/** Sizes the wheel as the page would, and allows pointer capture. */
function layout() {
  const c = wheel()
  vi.spyOn(c, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 240, height: 240, right: 240, bottom: 240, x: 0, y: 0, toJSON: () => ({}) })
  c.setPointerCapture = vi.fn()
  return c
}

describe('ColourWheelDialog', () => {
  it('starts from the given colour, draws the wheel at its brightness, and is accessible', async () => {
    render(<ColourWheelDialog open onClose={() => {}} initial="#9A1115" onPick={() => {}} />)
    expect(hexBox()).toHaveValue('#9a1115')
    expect([slider('Hue').value, slider('Saturation').value, slider('Brightness').value]).toEqual(['358', '89', '60'])
    const image = putImageData.mock.calls.at(-1)![0] as { data: Uint8ClampedArray; width: number }
    const pixel = (x: number, y: number) => [...image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)]
    // The middle is grey at that brightness, the right edge is the full hue, the corner is empty.
    expect(pixel(240, 240)).toEqual([154, 154, 154, 255])
    expect(pixel(470, 240).slice(3)).toEqual([255])
    expect(pixel(0, 0)).toEqual([0, 0, 0, 0])
    await expectAccessible()
  })

  it('starts from red when the starting colour is not a hex', () => {
    render(<ColourWheelDialog open onClose={() => {}} initial="red paint" onPick={() => {}} />)
    expect(hexBox()).toHaveValue('#ff0000')
  })

  it('picks from the wheel by tap and drag, keeping brightness, and clamps outside the edge', () => {
    render(<ColourWheelDialog open onClose={() => {}} initial="#FF0000" onPick={() => {}} />)
    const c = layout()
    fireEvent.pointerDown(c, { clientX: 120, clientY: 240, pointerId: 1 })
    expect(c.setPointerCapture).toHaveBeenCalledWith(1)
    expect(hexBox()).toHaveValue('#80ff00')
    expect([slider('Hue').value, slider('Saturation').value]).toEqual(['90', '100'])
    fireEvent.pointerMove(c, { clientX: 0, clientY: 120, buttons: 1 })
    expect(slider('Hue').value).toBe('180')
    fireEvent.pointerMove(c, { clientX: 240, clientY: 120, buttons: 0 })
    expect(slider('Hue').value).toBe('180')
    fireEvent.pointerDown(c, { clientX: 120, clientY: 120, pointerId: 1 })
    expect(slider('Saturation').value).toBe('0')
    fireEvent.pointerDown(c, { clientX: 900, clientY: 120, pointerId: 1 })
    expect([slider('Hue').value, slider('Saturation').value]).toEqual(['0', '100'])
  })

  it('moves with the sliders, and redraws the wheel when brightness changes', () => {
    render(<ColourWheelDialog open onClose={() => {}} initial="#FF0000" onPick={() => {}} />)
    const draws = putImageData.mock.calls.length
    fireEvent.change(slider('Hue'), { target: { value: '120' } })
    expect(hexBox()).toHaveValue('#00ff00')
    expect(putImageData).toHaveBeenCalledTimes(draws)
    fireEvent.change(slider('Saturation'), { target: { value: '0' } })
    expect(hexBox()).toHaveValue('#ffffff')
    fireEvent.change(slider('Brightness'), { target: { value: '50' } })
    expect(hexBox()).toHaveValue('#808080')
    expect(putImageData).toHaveBeenCalledTimes(draws + 1)
  })

  it('follows a typed hex, ignores one that is not finished, and finds paints for the colour', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    const onClose = vi.fn()
    render(<ColourWheelDialog open onClose={onClose} initial="#FF0000" onPick={onPick} />)
    await user.clear(hexBox())
    await user.type(hexBox(), '#00ff')
    // Three digits are a shorthand colour (#00f, blue); four are nothing, so it stays blue.
    expect(slider('Hue').value).toBe('240')
    await user.type(hexBox(), '00')
    expect([hexBox().value, slider('Hue').value, slider('Saturation').value]).toEqual(['#00ff00', '120', '100'])
    await user.click(screen.getByRole('button', { name: 'Find paints' }))
    expect(onPick).toHaveBeenCalledWith('#00ff00')
    expect(onClose).toHaveBeenCalled()
  })

  it('still works when the browser will not give a canvas', () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null)
    render(<ColourWheelDialog open onClose={() => {}} initial="#336699" onPick={() => {}} />)
    expect(hexBox()).toHaveValue('#336699')
    expect(putImageData).not.toHaveBeenCalled()
  })

  it('shows nothing while closed', () => {
    render(<ColourWheelDialog open={false} onClose={() => {}} initial="#FF0000" onPick={() => {}} />)
    expect(screen.queryByRole('slider', { name: 'Hue' })).toBeNull()
  })
})
