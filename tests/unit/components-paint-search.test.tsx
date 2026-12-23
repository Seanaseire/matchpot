// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ColourDropper } from '@/components/ColourDropper'
import { PaintSearch, PaintSearchDialog } from '@/components/PaintSearchDialog'

import { expectAccessible } from '../helpers/a11y'
import { installPictureFakes, picture } from '../helpers/fakes/image'

const paints = [
  { kind: 'colour', hex: '#9A1115' },
  { kind: 'paint', id: 'citadel-mephiston-red', name: 'Mephiston Red', code: null, brand: 'Citadel', range: 'Base', hex: '#9A1115', type: 'paint', finish: 'matt' },
  { kind: 'paint', id: 'vallejo-70-957', name: 'Flat Red', code: '70.957', brand: 'Vallejo', range: null, hex: '#9B1B1E', type: 'wash', finish: null },
]
const answer = (results: unknown[] = paints, ok = true) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => ({ results }) })))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (window as { EyeDropper?: unknown }).EyeDropper
})

describe('PaintSearchDialog', () => {
  it('searches as you type, lists paints only, and picks one', async () => {
    const user = userEvent.setup()
    answer()
    const onPick = vi.fn()
    render(<PaintSearchDialog open onClose={() => {}} onPick={onPick} exclude={['vallejo-70-957']} />)
    expect(screen.getByRole('dialog', { name: 'Add a paint' })).toBeInTheDocument()
    expect(screen.getByText('Type to search all paints, or pick a colour to find the nearest.')).toBeInTheDocument()
    const box = screen.getByRole('searchbox', { name: 'Search paints' })
    expect(box).toHaveFocus()
    expect(box).toHaveAttribute('placeholder', 'Name, code, brand or #hex')
    await user.type(box, 'red')
    const red = await screen.findByRole('button', { name: /Mephiston Red/ })
    expect(fetch).toHaveBeenLastCalledWith('/api/search?q=red', expect.anything())
    expect(red).toHaveTextContent(/^Mephiston RedCitadel$/)
    // Already in the palette: shown, but not pickable.
    const flat = screen.getByRole('button', { name: /Flat Red/ })
    expect(flat).toBeDisabled()
    expect(flat).toHaveTextContent('In the palette')
    await user.click(red)
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'citadel-mephiston-red' }))
    await expectAccessible()
  })

  it('says when nothing is found, goes back to the hint when emptied, and Enter does not submit', async () => {
    const user = userEvent.setup()
    answer([])
    const submit = vi.fn((e: React.FormEvent) => e.preventDefault())
    render(
      <form onSubmit={submit}>
        <PaintSearch onPick={() => {}} exclude={[]} pickedLabel="In my collection" autoFocus={false} listClassName="h-40" />
      </form>,
    )
    const box = screen.getByRole('searchbox')
    expect(box).not.toHaveFocus()
    expect(box).toHaveAttribute('placeholder', 'Paint name, code or brand')
    expect(screen.getByText('Type to search all paints.')).toBeInTheDocument()
    await user.type(box, 'zzz{Enter}')
    expect(submit).not.toHaveBeenCalled()
    expect(await screen.findByText('No paints found.')).toBeInTheDocument()
    await user.clear(box)
    expect(screen.getByText('Type to search all paints.')).toBeInTheDocument()
  })

  it('keeps the last results when a search fails or is cancelled', async () => {
    const user = userEvent.setup()
    answer()
    render(<PaintSearch onPick={() => {}} exclude={[]} pickedLabel="x" />)
    await user.type(screen.getByRole('searchbox'), 'red')
    await screen.findByRole('button', { name: /Mephiston Red/ })
    answer([], false)
    await user.type(screen.getByRole('searchbox'), 'd')
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    await user.type(screen.getByRole('searchbox'), 'd')
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByRole('button', { name: /Mephiston Red/ })).toBeInTheDocument()
  })

  it('shows nothing while closed, with a custom title when open', () => {
    const { rerender } = render(<PaintSearchDialog open={false} onClose={() => {}} onPick={() => {}} exclude={[]} />)
    expect(screen.queryByRole('searchbox')).toBeNull()
    rerender(<PaintSearchDialog open onClose={() => {}} onPick={() => {}} exclude={[]} title="Add to saved palette" pickedLabel="Already in it" />)
    expect(screen.getByRole('dialog', { name: 'Add to saved palette' })).toBeInTheDocument()
  })
})

describe('ColourDropper', () => {
  beforeEach(() => {
    installPictureFakes()
    picture.width = 800
    picture.height = 500
    picture.failImages = false
    picture.noContext = false
    // Left half red, right half green; the top-left corner is see-through.
    picture.pixel = (x, y) => (x < 3 && y < 3 ? [0, 0, 0, 0] : x < 400 ? [200, 20, 20, 255] : [20, 200, 20, 255])
  })

  const setup = () => {
    const onPick = vi.fn()
    render(
      <ColourDropper onPick={onPick}>
        <input aria-label="Search" />
      </ColourDropper>,
    )
    return onPick
  }

  it('picks from the screen with the EyeDropper where the browser has one, and ignores a cancel', async () => {
    const user = userEvent.setup()
    const open = vi.fn().mockResolvedValueOnce({ sRGBHex: '#3366CC' }).mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'))
    ;(window as { EyeDropper?: unknown }).EyeDropper = class {
      open = open
    }
    const onPick = setup()
    await user.click(screen.getByRole('button', { name: 'Pick a colour from the screen' }))
    expect(onPick).toHaveBeenCalledWith('#3366cc')
    await user.click(screen.getByRole('button', { name: 'Pick a colour from the screen' }))
    expect(onPick).toHaveBeenCalledTimes(1)
    await expectAccessible()
  })

  it('falls back to the browser’s colour picker without an EyeDropper', async () => {
    const user = userEvent.setup()
    const onPick = setup()
    const colourInput = document.querySelector<HTMLInputElement>('input[type=color]')!
    const click = vi.spyOn(colourInput, 'click')
    await user.click(screen.getByRole('button', { name: 'Pick a colour from the screen' }))
    expect(click).toHaveBeenCalled()
    fireEvent.change(colourInput, { target: { value: '#AABBCC' } })
    expect(onPick).toHaveBeenCalledWith('#aabbcc')
  })

  it('picks from a photo, averaging the pixels around the tap and skipping see-through ones, and removes it', async () => {
    const onPick = setup()
    const fileInput = document.querySelector<HTMLInputElement>('input[type=file]')!
    const click = vi.spyOn(fileInput, 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Pick a colour from a photo' }))
    expect(click).toHaveBeenCalled()
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [new File(['x'], 'mini.png', { type: 'image/png' })] } })
      await new Promise((r) => setTimeout(r, 5))
    })
    const canvas = screen.getByLabelText('Your photo. Tap or drag on it to pick a colour.') as HTMLCanvasElement
    expect([canvas.width, canvas.height, picture.drawn, picture.revoked]).toEqual([800, 500, 1, ['blob:fake/1']])
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 250, right: 400, bottom: 250, x: 0, y: 0, toJSON: () => ({}) })
    canvas.setPointerCapture = vi.fn()

    fireEvent.pointerDown(canvas, { clientX: 100, clientY: 100, pointerId: 1 })
    expect(onPick).toHaveBeenLastCalledWith('#c81414')
    fireEvent.pointerMove(canvas, { clientX: 300, clientY: 100, buttons: 1 })
    expect(onPick).toHaveBeenLastCalledWith('#14c814')
    fireEvent.pointerMove(canvas, { clientX: 10, clientY: 10, buttons: 0 })
    expect(onPick).toHaveBeenCalledTimes(2)
    // Off the edge counts as the edge; the corner is see-through apart from the edge pixels picked.
    fireEvent.pointerDown(canvas, { clientX: -50, clientY: -50, pointerId: 1 })
    expect(onPick).toHaveBeenCalledTimes(2)
    fireEvent.pointerDown(canvas, { clientX: 900, clientY: 900, pointerId: 1 })
    expect(onPick).toHaveBeenLastCalledWith('#14c814')
    await expectAccessible()

    fireEvent.click(screen.getByRole('button', { name: 'Remove the photo' }))
    expect(screen.queryByLabelText(/Your photo/)).toBeNull()
  })

  it('shrinks a large photo, and copes with a canvas that cannot draw', async () => {
    picture.width = 4000
    picture.height = 1000
    picture.noContext = true
    const onPick = setup()
    await act(async () => {
      fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [new File(['x'], 'big.jpg', { type: 'image/jpeg' })] } })
      await new Promise((r) => setTimeout(r, 5))
    })
    const canvas = screen.getByLabelText(/Your photo/) as HTMLCanvasElement
    expect([canvas.width, canvas.height, picture.drawn]).toEqual([1200, 300, 0])
    canvas.setPointerCapture = vi.fn()
    fireEvent.pointerDown(canvas, { clientX: 1, clientY: 1, pointerId: 1 })
    expect(onPick).not.toHaveBeenCalled()
  })

  it('says when a file is not an image or cannot be opened, and ignores no file', async () => {
    setup()
    const fileInput = document.querySelector<HTMLInputElement>('input[type=file]')!
    fireEvent.change(fileInput, { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    expect(screen.getByRole('alert')).toHaveTextContent('That file is not an image.')
    picture.failImages = true
    await act(async () => {
      fireEvent.change(fileInput, { target: { files: [new File(['x'], 'broken.png', { type: 'image/png' })] } })
      await new Promise((r) => setTimeout(r, 5))
    })
    expect(screen.getByRole('alert')).toHaveTextContent('That image could not be opened.')
    expect(picture.revoked).toEqual(['blob:fake/1'])
    fireEvent.change(fileInput, { target: { files: [] } })
    expect(screen.queryByLabelText(/Your photo/)).toBeNull()
    expect(within(document.body).getByRole('alert')).toBeInTheDocument()
  })
})
