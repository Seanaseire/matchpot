// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PaletteBoard } from '@/components/PaletteBoard'
import type { Saver } from '@/components/SavePaletteButton'
import type { BoardPalette, BoardSlot, NearestPaint } from '@/server/palette'

import { expectAccessible } from '../helpers/a11y'
import { installMatchMedia, setReducedMotion } from '../helpers/fakes/match-media'

vi.mock('@/server/actions/palettes', () => ({ savePalette: vi.fn(), updatePalette: vi.fn() }))

const slot = (id: string, name: string, hex: string, over: Partial<BoardSlot> = {}): BoardSlot => ({ id, name, brandName: 'Citadel', code: null, hex, type: 'paint', finish: 'matt', locked: false, ...over })
const RED = slot('red', 'Mephiston Red', '#9A1115')
const GREEN = slot('green', 'Caliban Green', '#00401F', { code: 'C1' })
const BLUE = slot('blue', 'Macragge Blue', '#0D407F', { type: 'wash' })
const YELLOW = slot('yellow', 'Averland Sunset', '#FBB81C')
const palette = (slots = [RED, GREEN, BLUE], made: BoardPalette['made'] = 'triadic'): BoardPalette => ({ slots, made })
const near = (id: string, name: string, distance: number): NearestPaint => ({ ...slot(id, name, '#A01010', { brandName: 'Vallejo', code: '70.9' }), distance })

const brands = [{ id: 'citadel', name: 'Citadel' }, { id: 'vallejo', name: 'Vallejo' }, { id: 'tamiya', name: 'Tamiya' }]
const guest: Saver = { kind: 'guest' }
const account: Saver = { kind: 'account', projects: [], editing: null }

/** A stand-in server: /api/palette answers `next`, /api/palette/nearest answers `nearest`. */
const server = {
  next: palette([YELLOW, GREEN, BLUE]) as BoardPalette | null,
  nearest: [near('n1', 'Flat Red', 1.2), near('n2', 'Gory Red', 2.5)] as NearestPaint[],
  ok: true,
  fail: false,
}
function installServer() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (server.fail) throw new TypeError('offline')
      const body = url.startsWith('/api/palette/nearest') ? { nearest: server.nearest } : { palette: server.next }
      return { ok: server.ok, json: async () => body }
    }),
  )
}
const fetched = () => vi.mocked(fetch).mock.calls.map(([u]) => String(u))

const board = (over: Partial<React.ComponentProps<typeof PaletteBoard>> = {}) =>
  render(<PaletteBoard initial={palette()} harmony="triadic" brands={[]} excludeBrands={[]} allBrands={brands} saver={guest} own={false} {...over} />)
const columns = () => screen.getAllByRole('listitem').filter((li) => li.parentElement?.tagName === 'OL')
const names = () => columns().map((c) => c.querySelector('.line-clamp-2')?.textContent)

beforeEach(() => {
  server.next = palette([YELLOW, GREEN, BLUE])
  server.nearest = [near('n1', 'Flat Red', 1.2), near('n2', 'Gory Red', 2.5)]
  server.ok = true
  server.fail = false
  installServer()
  installMatchMedia(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('PaletteBoard: the toolbar', () => {
  it('shows the palette, and generates a new one keeping locked colours', async () => {
    const user = userEvent.setup()
    board({ initial: palette([{ ...RED, locked: true }, GREEN, BLUE]) })
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue'])
    expect(columns()[1]).toHaveTextContent('Citadel · C1')
    expect(columns()[0]).toHaveTextContent('#9A1115')
    expect(screen.getByRole('link', { name: /Share/ })).toHaveAttribute('href', '/palette?p=red,green,blue&lock=0&h=triadic')
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Generate' }))
    expect(fetched()[0]).toMatch(/^\/api\/palette\?p=red,green,blue&lock=0&h=triadic&gen=\d+$/)
    await waitFor(() => expect(names()).toEqual(['Averland Sunset', 'Caliban Green', 'Macragge Blue']))
  })

  it('changes the harmony, shows which one "any" made, and generates on Space away from controls', async () => {
    const user = userEvent.setup()
    server.next = palette([RED, GREEN], 'analogous')
    board({ harmony: 'any', initial: palette([RED, GREEN], 'complementary') })
    const select = screen.getByRole('combobox', { name: 'Harmony' })
    expect(within(select).getByRole('option', { name: 'Any harmony (Complementary)' })).toBeInTheDocument()
    await user.selectOptions(select, 'random')
    // Random is the default, so the address leaves it out.
    expect(fetched()[0]).not.toContain('h=')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Harmony' })).toHaveValue('random'))
    expect(within(select).getByRole('option', { name: 'Any harmony' })).toBeInTheDocument()

    fireEvent.keyDown(document.body, { code: 'Space' })
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    fireEvent.keyDown(document.body, { code: 'Space', repeat: true })
    fireEvent.keyDown(document.body, { code: 'KeyA' })
    fireEvent.keyDown(select, { code: 'Space' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('cycles brands through only, left out and off, with a label for what is chosen', async () => {
    const user = userEvent.setup()
    board()
    const summary = screen.getByText('All brands', { selector: 'summary' })
    await user.click(summary)
    const button = (name: RegExp) => screen.getByRole('button', { name })
    await user.click(button(/^Citadel: not chosen/))
    expect(fetched().at(-1)).toContain('b=citadel')
    await waitFor(() => expect(screen.getByText('Citadel', { selector: 'summary' })).toBeInTheDocument())
    await user.click(button(/^Vallejo: not chosen/))
    await waitFor(() => expect(screen.getByText('2 brands', { selector: 'summary' })).toBeInTheDocument())
    await user.click(button(/^Citadel: only use/))
    await waitFor(() => expect(button(/^Citadel: excluded/)).toBeInTheDocument())
    expect(fetched().at(-1)).toContain('xb=citadel')
    expect(screen.getByText(/^Vallejo \(.1\)$/, { selector: 'summary' })).toBeInTheDocument()
    await user.click(button(/^Citadel: excluded/))
    await waitFor(() => expect(button(/^Citadel: not chosen/)).toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'All brands' }))
    await waitFor(() => expect(screen.getByText('All brands', { selector: 'summary' })).toBeInTheDocument())
  })

  it('offers "My paints" to an account, and explains an empty result', async () => {
    const user = userEvent.setup()
    server.next = null
    const { unmount } = board({ saver: account })
    await user.click(screen.getByRole('button', { name: 'My paints' }))
    expect(fetched()[0]).toContain('own=1')
    expect(await screen.findByText(/Your collection does not have enough paints for this/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add paints to your collection' })).toHaveAttribute('href', '/collection')
    expect(screen.getByRole('button', { name: 'My paints' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: /Share/ })).toHaveAttribute('href', '/palette?h=triadic')
    expect(screen.getByRole('button', { name: /Add/ })).toBeDisabled()
    // The board keeps its own state, so these are fresh boards.
    unmount()
    const second = board({ initial: null, brands: ['citadel'], saver: account, own: true })
    expect(screen.getByText(/from the chosen brands/)).toBeInTheDocument()
    second.unmount()
    board({ initial: null, brands: ['citadel'] })
    expect(screen.getByText('The chosen brands do not have enough paints for a palette. Choose more brands.')).toBeInTheDocument()
  })

  it('copies the link, or opens it when the clipboard is blocked', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn<(t: string) => Promise<void>>(async () => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    board()
    await user.click(screen.getByRole('link', { name: /Share/ }))
    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/palette?p=red,green,blue&h=triadic')
    expect(screen.getByRole('link', { name: /Link copied/ })).toBeInTheDocument()
    await act(async () => vi.advanceTimersByTime(2000))
    expect(screen.getByRole('link', { name: /Share/ })).toBeInTheDocument()
    writeText.mockRejectedValue(new Error('denied'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {}) // jsdom does not navigate
    await user.click(screen.getByRole('link', { name: /Share/ }))
    expect(screen.queryByRole('link', { name: /Link copied/ })).toBeNull()
    error.mockRestore()
  })

  it('keeps the newest palette when generates overlap, and ignores a failed one', async () => {
    const user = userEvent.setup()
    const answers: Array<(p: BoardPalette) => void> = []
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => answers.push((p) => resolve({ ok: true, json: async () => ({ palette: p }) })))))
    board()
    await user.click(screen.getByRole('button', { name: 'Generate' }))
    expect(screen.getByRole('button', { name: 'Generate' })).toHaveAttribute('aria-busy', 'true')
    fireEvent.keyDown(document.body, { code: 'Space' })
    await act(async () => answers[1]!(palette([YELLOW, BLUE])))
    await act(async () => answers[0]!(palette([GREEN, RED])))
    expect(names()).toEqual(['Averland Sunset', 'Macragge Blue'])
    expect(screen.getByRole('button', { name: 'Generate' })).toHaveAttribute('aria-busy', 'false')
    installServer()
    server.ok = false
    await user.click(screen.getByRole('button', { name: 'Generate' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled())
    expect(names()).toEqual(['Averland Sunset', 'Macragge Blue'])
  })

  /**
   * A request that does not get through used to leave the button spinning and then do nothing at
   * all, so there was no way to tell a failure from an imagined click. A request that does get
   * through but cannot make a palette is a different case, handled separately below.
   */
  it('says so when a generate does not get through, and stops saying it once one works', async () => {
    const user = userEvent.setup()
    board()
    const generate = () => user.click(screen.getByRole('button', { name: 'Generate' }))
    const message = () => screen.queryByText('The palette could not be loaded. Try again.')
    expect(message()).toBeNull()

    // A refused request.
    server.ok = false
    await generate()
    expect(await screen.findByText('The palette could not be loaded. Try again.')).toBeInTheDocument()
    // The palette on screen is kept, rather than cleared.
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue'])

    // A working one clears it again.
    server.ok = true
    await generate()
    await waitFor(() => expect(message()).toBeNull())
    expect(names()).toEqual(['Averland Sunset', 'Caliban Green', 'Macragge Blue'])

    // A network error, which used to become an unhandled rejection.
    server.fail = true
    await generate()
    expect(await screen.findByText('The palette could not be loaded. Try again.')).toBeInTheDocument()
  })

  it('says so when adding a colour does not get through', async () => {
    const user = userEvent.setup()
    board()
    server.fail = true
    await user.click(screen.getByRole('button', { name: 'Options for Macragge Blue' }))
    await user.click(screen.getByRole('menuitem', { name: 'Add a colour below' }))
    expect(await screen.findByText('The palette could not be loaded. Try again.')).toBeInTheDocument()
    expect(names()).toHaveLength(3)
  })
})

describe('PaletteBoard: each colour', () => {
  it('locks, moves, removes and adds colours from the menu (phone names)', async () => {
    const user = userEvent.setup()
    server.next = palette([RED, GREEN, BLUE, YELLOW])
    board()
    await user.click(screen.getByRole('button', { name: 'Lock Mephiston Red' }))
    expect(screen.getByRole('button', { name: 'Unlock Mephiston Red' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: /Share/ }).getAttribute('href')).toContain('lock=0')
    await user.click(screen.getByRole('button', { name: 'Unlock Mephiston Red' }))

    const menu = async (name: string, item: string) => {
      await user.click(screen.getByRole('button', { name: `Options for ${name}` }))
      await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: item }))
    }
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    expect(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Move up' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    await menu('Mephiston Red', 'Move down')
    expect(names()).toEqual(['Caliban Green', 'Mephiston Red', 'Macragge Blue'])
    await menu('Mephiston Red', 'Move up')
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue'])
    await menu('Caliban Green', 'Add a colour below')
    expect(fetched().at(-1)).toMatch(/p=red,green,blue&lock=0,1,2&h=triadic&n=4&gen=\d+/)
    await waitFor(() => expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Averland Sunset', 'Macragge Blue']))
    await menu('Averland Sunset', 'Remove')
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue'])
    await menu('Macragge Blue', 'Remove')
    await menu('Caliban Green', 'Remove') // two left: Remove is disabled now
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green'])
  })

  it('adds to a random palette with the board’s harmony choice', async () => {
    const user = userEvent.setup()
    board({ initial: palette([RED, GREEN], null), harmony: 'analogous' })
    await user.click(screen.getByRole('button', { name: 'Options for Caliban Green' }))
    await user.click(screen.getByRole('menuitem', { name: 'Add a colour below' }))
    expect(fetched().at(-1)).toMatch(/p=red,green&lock=0,1&h=analogous&n=3/)
  })

  it('cannot add past 10 colours, from the menu or the search', async () => {
    const user = userEvent.setup()
    const ten = Array.from({ length: 10 }, (_, i) => slot(`c${i}`, `Colour ${i}`, '#808080'))
    board({ initial: palette(ten, null) })
    expect(screen.getByRole('button', { name: /Add/ })).toHaveAttribute('title', 'A palette holds at most 10 colours')
    await user.click(screen.getByRole('button', { name: 'Options for Colour 0' }))
    expect(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Add a colour below' })).toBeDisabled()
  })

  it('adds a colour only when the server has one, and only for the newest request', async () => {
    const user = userEvent.setup()
    server.next = palette([RED, GREEN, BLUE]) // no fourth colour
    board()
    await user.click(screen.getByRole('button', { name: 'Options for Macragge Blue' }))
    await user.click(screen.getByRole('menuitem', { name: 'Add a colour below' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled())
    expect(names()).toHaveLength(3)
    server.ok = false
    await user.click(screen.getByRole('button', { name: 'Options for Macragge Blue' }))
    await user.click(screen.getByRole('menuitem', { name: 'Add a colour below' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled())
    expect(names()).toHaveLength(3)

    const answers: Array<(p: BoardPalette) => void> = []
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => answers.push((p) => resolve({ ok: true, json: async () => ({ palette: p }) })))))
    await user.click(screen.getByRole('button', { name: 'Options for Macragge Blue' }))
    await user.click(screen.getByRole('menuitem', { name: 'Add a colour below' }))
    // Generate is disabled while a colour is added; Space still starts one.
    fireEvent.keyDown(document.body, { code: 'Space' })
    await act(async () => answers[0]!(palette([RED, GREEN, BLUE, YELLOW])))
    expect(names()).toHaveLength(3)
    await act(async () => answers[1]!(palette([RED, GREEN])))
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green'])
  })

  it('adds a paint found by search, locked, at the end', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [{ kind: 'paint', id: 'yellow', name: 'Averland Sunset', code: null, brand: 'Citadel', range: 'Base', hex: '#FBB81C', type: 'paint', finish: 'matt' }] }) })))
    board()
    await user.click(screen.getByRole('button', { name: /Add/ }))
    await user.type(screen.getByRole('searchbox'), 'sun')
    await user.click(await screen.findByRole('button', { name: /Averland Sunset/ }))
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue', 'Averland Sunset'])
    expect(screen.getByRole('button', { name: 'Unlock Averland Sunset' })).toBeInTheDocument()
  })
})

describe('PaletteBoard: nearest paints', () => {
  it('on phones steps through them in the colour’s place, and keeps one', async () => {
    const user = userEvent.setup()
    board({ brands: ['vallejo'], excludeBrands: ['tamiya'], own: true, saver: account })
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    await user.click(screen.getByRole('menuitem', { name: 'Compare with nearest paints' }))
    expect(fetched().at(-1)).toBe('/api/palette/nearest?id=red&exclude=green%2Cblue&b=vallejo&xb=tamiya&own=1')
    const group = await screen.findByRole('group', { name: 'Comparing Mephiston Red with its nearest paints' })
    expect(within(group).getByText('1 of 2')).toBeInTheDocument()
    expect(columns()[0]).toHaveTextContent('Flat Red')
    expect(columns()[0]).toHaveTextContent('Difference 1.2 from Mephiston Red')
    await user.click(within(group).getByRole('button', { name: 'Next nearest paint' }))
    expect(within(group).getByText('2 of 2')).toBeInTheDocument()
    await user.click(within(group).getByRole('button', { name: 'Next nearest paint' }))
    expect(within(group).getByText('1 of 2')).toBeInTheDocument()
    await user.click(within(group).getByRole('button', { name: 'Previous nearest paint' }))
    expect(within(group).getByText('2 of 2')).toBeInTheDocument()
    await expectAccessible()
    await user.click(within(group).getByRole('button', { name: 'Use this paint' }))
    expect(names()[0]).toBe('Gory Red')
    expect(screen.getByRole('button', { name: 'Unlock Gory Red' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /^Comparing/ })).toBeNull()
  })

  it('on phones goes back to the colour, and says when there are none or they failed to load', async () => {
    const user = userEvent.setup()
    server.nearest = [near('n1', 'Only One', 3)]
    board()
    const compare = async (name: string) => {
      await user.click(screen.getByRole('button', { name: `Options for ${name}` }))
      await user.click(screen.getByRole('menuitem', { name: /nearest paints|Stop comparing/ }))
    }
    await compare('Mephiston Red')
    const group = await screen.findByRole('group', { name: /^Comparing/ })
    expect(within(group).getByRole('button', { name: 'Next nearest paint' })).toBeDisabled()
    await user.click(within(group).getByRole('button', { name: 'Back to Mephiston Red' }))
    expect(screen.queryByRole('group', { name: /^Comparing/ })).toBeNull()

    server.nearest = []
    await compare('Caliban Green')
    expect(await screen.findByText('No close paints.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to Caliban Green' }))
    server.ok = false
    await compare('Caliban Green')
    expect(await screen.findByText('The nearest paints could not be loaded.')).toBeInTheDocument()
    await compare('Caliban Green') // "Stop comparing"
    expect(screen.queryByText('The nearest paints could not be loaded.')).toBeNull()
    server.fail = true
    await compare('Macragge Blue')
    expect(await screen.findByText('The nearest paints could not be loaded.')).toBeInTheDocument()
  })

  it('shows "finding" while loading, and drops a late answer after it was closed', async () => {
    const user = userEvent.setup()
    let answer!: () => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => (answer = () => resolve({ ok: true, json: async () => ({ nearest: server.nearest }) })))))
    board()
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    await user.click(screen.getByRole('menuitem', { name: 'Compare with nearest paints' }))
    expect(screen.getByRole('group', { name: /^Comparing/ })).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Finding the nearest paints…')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    await user.click(screen.getByRole('menuitem', { name: 'Stop comparing' }))
    await act(async () => answer())
    expect(screen.queryByRole('group', { name: /^Comparing/ })).toBeNull()
    let fail!: () => void
    vi.stubGlobal('fetch', vi.fn(() => new Promise((_, reject) => (fail = () => reject(new TypeError('offline'))))))
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    await user.click(screen.getByRole('menuitem', { name: 'Compare with nearest paints' }))
    await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
    await user.click(screen.getByRole('menuitem', { name: 'Stop comparing' }))
    await act(async () => fail())
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
  })

  it('on desktop stacks them above the colour, each with a button to use it', async () => {
    const user = userEvent.setup()
    installMatchMedia(true)
    board()
    await user.click(screen.getByRole('button', { name: 'Nearest paints to Mephiston Red' }))
    const stack = await screen.findByRole('list', { name: 'Nearest paints to Mephiston Red' })
    expect(within(stack).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Flat RedVallejo · 70.9Difference 1.2', 'Gory RedVallejo · 70.9Difference 2.5'])
    // The colour itself stays as it is.
    expect(names()[0]).toBe('Mephiston Red')
    await user.click(within(stack).getByRole('button', { name: 'Use Gory Red instead of Mephiston Red' }))
    expect(names()[0]).toBe('Gory Red')
    expect(screen.queryByRole('list', { name: /Nearest paints/ })).toBeNull()
    // The menu has no Compare on desktop: it has its own button.
    await user.click(screen.getByRole('button', { name: 'Options for Gory Red' }))
    expect(within(screen.getByRole('menu')).getAllByRole('menuitem').map((b) => b.getAttribute('aria-label'))).toEqual(['Move left', 'Move right', 'Add a colour to the right', 'Remove'])
  })

  it('does not swap in a paint that is already in the palette', async () => {
    const user = userEvent.setup()
    installMatchMedia(true)
    server.nearest = [{ ...GREEN, distance: 4 }]
    board()
    await user.click(screen.getByRole('button', { name: 'Nearest paints to Mephiston Red' }))
    await user.click(await screen.findByRole('button', { name: 'Use Caliban Green instead of Mephiston Red' }))
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue'])
  })
})

describe('PaletteBoard: dragging columns (desktop)', () => {
  beforeEach(() => {
    installMatchMedia(true)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
    vi.spyOn(HTMLOListElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400, x: 0, y: 0, toJSON: () => ({}) })
    Element.prototype.setPointerCapture = vi.fn()
  })
  const pointer = (el: Element, type: 'pointerDown' | 'pointerMove' | 'pointerUp', clientX: number, over: object = {}) =>
    fireEvent[type](el, { pointerType: 'mouse', button: 0, pointerId: 1, clientX, ...over })

  it('moves the column under the pointer, lifted while it moves, and does not open the paint after', async () => {
    board()
    const first = columns()[0]!
    pointer(first, 'pointerDown', 50)
    pointer(first, 'pointerMove', 52) // under 5px: not a drag yet
    expect(first).not.toHaveClass('shadow-2xl')
    pointer(first, 'pointerMove', 160)
    expect(names()).toEqual(['Caliban Green', 'Mephiston Red', 'Macragge Blue'])
    const lifted = columns()[1]!
    expect(lifted).toHaveClass('shadow-2xl')
    expect(lifted.style.transform).toBe('translateX(10px)')
    pointer(lifted, 'pointerMove', 170)
    expect(lifted.style.transform).toBe('translateX(20px)')
    pointer(lifted, 'pointerUp', 170)
    expect(lifted).not.toHaveClass('shadow-2xl')
    const link = within(lifted).getAllByRole('link')[0]!
    const click = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(click)
    expect(click.defaultPrevented).toBe(true)
    await new Promise((r) => setTimeout(r, 5))
    const later = new MouseEvent('click', { bubbles: true, cancelable: true })
    link.dispatchEvent(later)
    expect(later.defaultPrevented).toBe(false)
  })

  it('ignores touch, other buttons, phones, presses on controls, and other pointers', () => {
    const { rerender } = board()
    const first = columns()[0]!
    pointer(first, 'pointerDown', 50, { pointerType: 'touch' })
    pointer(first, 'pointerMove', 250)
    pointer(first, 'pointerDown', 50, { button: 2 })
    pointer(first, 'pointerMove', 250)
    pointer(within(first).getByRole('button', { name: 'Lock Mephiston Red' }), 'pointerDown', 50)
    pointer(first, 'pointerMove', 250)
    expect(names()[0]).toBe('Mephiston Red')
    pointer(first, 'pointerDown', 50)
    pointer(first, 'pointerMove', 250, { pointerId: 2 })
    expect(names()[0]).toBe('Mephiston Red')
    pointer(first, 'pointerUp', 50)
    // A press with no move is a click, not a drag.
    pointer(first, 'pointerDown', 50)
    fireEvent.pointerCancel(first)
    installMatchMedia(false)
    rerender(<PaletteBoard initial={palette()} harmony="triadic" brands={[]} excludeBrands={[]} allBrands={brands} saver={guest} own={false} />)
  })

  describe('gliding', () => {
    const animate = vi.fn()
    beforeEach(() => {
      animate.mockClear()
      ;(HTMLElement.prototype as { animate?: unknown }).animate = animate
      // Each column is 100px wide, laid out in the order it is in the page.
      vi.spyOn(HTMLLIElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLLIElement) {
        const left = [...this.parentElement!.children].indexOf(this) * 100
        return { left, top: 0, width: 100, height: 400, right: left + 100, bottom: 400, x: left, y: 0, toJSON: () => ({}) }
      })
    })
    afterEach(() => {
      delete (HTMLElement.prototype as { animate?: unknown }).animate
      setReducedMotion(false)
    })
    const slid = () => animate.mock.calls.map(([frames]) => (frames as Array<{ transform: string }>)[0]!.transform)

    it('slides the column that was passed into its place, and the dragged column home when let go', () => {
      board()
      const first = columns()[0]!
      pointer(first, 'pointerDown', 50)
      pointer(first, 'pointerMove', 160)
      // Caliban Green was at 100px and is now at 0: it starts 100px to the right of where it ends.
      expect(slid()).toEqual(['translateX(100px)'])
      expect(animate).toHaveBeenLastCalledWith([{ transform: 'translateX(100px)' }, { transform: 'translateX(0)' }], { duration: 160, easing: 'ease-out' })
      // The dragged column has the pointer again after being moved in the page.
      expect(Element.prototype.setPointerCapture).toHaveBeenLastCalledWith(1)
      animate.mockClear()
      pointer(columns()[1]!, 'pointerMove', 170)
      expect(animate).not.toHaveBeenCalled()
      pointer(columns()[1]!, 'pointerUp', 170)
      expect(slid()).toEqual(['translateX(20px)'])
    })

    it('slides both columns when one is moved with its menu', async () => {
      const user = userEvent.setup()
      board()
      await user.click(screen.getByRole('button', { name: 'Options for Mephiston Red' }))
      await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Move right' }))
      expect(names()).toEqual(['Caliban Green', 'Mephiston Red', 'Macragge Blue'])
      // Neither is being dragged, so both slide: the one moved right from 0, the other left from 100.
      expect(slid().sort()).toEqual(['translateX(-100px)', 'translateX(100px)'])
    })

    it('stays still when the visitor asks for less motion', () => {
      setReducedMotion(true)
      board()
      const first = columns()[0]!
      pointer(first, 'pointerDown', 50)
      pointer(first, 'pointerMove', 160)
      pointer(columns()[1]!, 'pointerUp', 160)
      expect(animate).not.toHaveBeenCalled()
    })

    it('slides a dragged column home from where it was let go, even if no other column moved', () => {
      board()
      const first = columns()[0]!
      pointer(first, 'pointerDown', 50)
      pointer(first, 'pointerMove', 90) // a drag, but still over its own column
      pointer(first, 'pointerUp', 50)
      expect(slid()).toEqual(['translateX(40px)'])
    })
  })

  it('keeps the column at the edge when dragged past the end', () => {
    board()
    const last = columns()[2]!
    pointer(last, 'pointerDown', 250)
    pointer(last, 'pointerMove', 900)
    expect(names()).toEqual(['Mephiston Red', 'Caliban Green', 'Macragge Blue'])
    pointer(last, 'pointerMove', -400)
    expect(names()).toEqual(['Macragge Blue', 'Mephiston Red', 'Caliban Green'])
    pointer(columns()[0]!, 'pointerUp', -400)
  })
})
