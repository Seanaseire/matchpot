// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AccountMenu } from '@/components/AccountMenu'
import { HeaderMenu } from '@/components/HeaderMenu'
import { MobileHeaderBar } from '@/components/MobileHeaderBar'
import { PaletteSlotMenu, useIsDesktop, type SlotMenuItem } from '@/components/PaletteSlotMenu'
import { SearchBox } from '@/components/SearchBox'

import { expectAccessible } from '../helpers/a11y'
import { installMatchMedia, setDesktop } from '../helpers/fakes/match-media'
import { nav } from '../helpers/navigation'

vi.mock('@/server/actions/auth', () => ({ signOutAction: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('HeaderMenu (phones)', () => {
  it('for a visitor: the main links, the theme and Log in, closing as a link is followed', async () => {
    const user = userEvent.setup()
    render(<HeaderMenu account={{ kind: 'guest' }} />)
    const button = screen.getByRole('button', { name: 'Menu' })
    const panel = document.getElementById(button.getAttribute('popovertarget')!)!
    await user.click(button)
    expect(panel).toHaveAttribute('data-popover-open')
    // jsdom treats a popover as hidden, open or not, so these queries include hidden elements.
    const links = within(panel).getAllByRole('link', { hidden: true }).map((a) => [a.textContent?.trim(), a.getAttribute('href')])
    expect(links).toEqual([['Palettes', '/palette'], ['Explore', '/explore'], ['Log in', '/login'], ['Terms', '/terms'], ['Privacy', '/privacy'], ['Buy me a coffee', 'https://buymeacoffee.com/matchpot']])
    expect(within(panel).getByRole('button', { name: 'Dark theme', hidden: true })).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('link', { name: 'Log in', hidden: true }))
    expect(panel).not.toHaveAttribute('data-popover-open')
    await expectAccessible()
  })

  it('for a new account: Finish signing up', () => {
    render(<HeaderMenu account={{ kind: 'incomplete' }} />)
    expect(screen.getByRole('link', { name: 'Finish signing up', hidden: true })).toHaveAttribute('href', '/welcome')
  })

  it('for an account: who is logged in, their pages, Admin for admins, and Log out', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<HeaderMenu account={{ kind: 'account', username: 'painter_one', admin: false }} />)
    expect(screen.getByText('Logged in as painter_one')).toBeInTheDocument()
    const names = () => screen.getAllByRole('link', { hidden: true }).map((a) => a.textContent?.trim())
    expect(names()).toEqual(['Palettes', 'Explore', 'Projects', 'My collection', 'My submissions', 'Settings', 'Terms', 'Privacy', 'Buy me a coffee'])
    rerender(<HeaderMenu account={{ kind: 'account', username: 'painter_one', admin: true }} />)
    expect(names()).toContain('Admin')
    expect(screen.getByRole('button', { name: 'Log out', hidden: true }).closest('form')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Menu' }))
    for (const name of ['Palettes', 'Explore', 'Projects', 'My collection', 'My submissions', 'Admin', 'Settings', 'Terms', 'Privacy']) {
      const link = screen.getByRole('link', { name, hidden: true })
      const panel = link.closest('[popover]') as HTMLElement
      panel.showPopover()
      fireEvent.click(link)
      expect(panel).not.toHaveAttribute('data-popover-open')
    }
  })
})

describe('AccountMenu (desktop)', () => {
  it('opens a short list from the username, and closes on Escape, a click outside or a link', async () => {
    const user = userEvent.setup()
    render(
      <>
        <AccountMenu username="painter_one" />
        <p>Outside</p>
      </>,
    )
    const button = screen.getByRole('button', { name: /painter_one/ })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Projects', 'My collection', 'My submissions', 'Settings'])
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    await expectAccessible()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('link')).toBeNull()

    await user.click(button)
    await user.click(screen.getByRole('link', { name: 'Projects' })) // inside: stays until the link closes it
    expect(screen.queryByRole('link')).toBeNull()
    await user.click(button)
    await user.keyboard('a')
    expect(screen.getAllByRole('link')).toHaveLength(4)
    await user.click(screen.getByText('Outside'))
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('as an icon says who is logged in, lists Admin for admins, and every link closes it', async () => {
    const user = userEvent.setup()
    render(<AccountMenu username="boss" admin display="icon" variant="floating" />)
    const button = screen.getByRole('button', { name: 'Account: boss' })
    await user.click(button)
    expect(button).toHaveClass('bg-neutral-900')
    expect(screen.getByText('Logged in as boss')).toBeInTheDocument()
    for (const name of ['My collection', 'My submissions', 'Admin', 'Settings']) {
      await user.click(screen.getByRole('link', { name }))
      expect(screen.queryByRole('link')).toBeNull()
      await user.click(button)
    }
  })

  it('as a pill uses the chosen style', () => {
    render(<AccountMenu username="painter_one" variant="floating" />)
    expect(screen.getByRole('button', { name: /painter_one/ })).toHaveClass('bg-white')
  })
})

describe('SearchBox', () => {
  const results = {
    results: [
      { kind: 'colour', hex: '#9A1115' },
      { kind: 'paint', id: 'citadel-mephiston-red', name: 'Mephiston Red', code: null, brand: 'Citadel', range: 'Base', hex: '#9A1115', type: 'paint', finish: 'matt' },
      { kind: 'paint', id: 'vallejo-70-957', name: 'Flat Red', code: '70.957', brand: 'Vallejo', range: null, hex: '#9B1B1E', type: 'wash', finish: 'metallic' },
    ],
  }
  const fetchResults = (body: unknown = results, ok = true) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok, json: async () => body })))

  it('suggests paints and colours as you type, and goes to the one chosen with the keyboard', async () => {
    const user = userEvent.setup()
    fetchResults()
    render(<SearchBox />)
    const box = screen.getByRole('combobox', { name: 'Search paints by name, code, brand or hex colour' })
    await user.type(box, 'red')
    const list = await screen.findByRole('listbox')
    expect(vi.mocked(fetch)).toHaveBeenLastCalledWith('/api/search?q=red&brands=1', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Colour #9A1115Find the nearest paints',
      'Mephiston RedCitadel · Base',
      'Flat RedWashMetallicVallejo · 70.957',
    ])
    expect(box).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(within(list).getAllByRole('option')[2]).toHaveAttribute('aria-selected', 'true')
    expect(box.getAttribute('aria-activedescendant')).toBe(within(list).getAllByRole('option')[2]!.id)
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(box).not.toHaveAttribute('aria-activedescendant')
    await user.keyboard('{Enter}')
    expect(nav.router.push).toHaveBeenLastCalledWith('/colour/9A1115')
    expect(screen.queryByRole('listbox')).toBeNull()
    await expectAccessible()
  })

  it('suggests a brand first, and goes to its page with all its colours', async () => {
    const user = userEvent.setup()
    fetchResults({ results: [{ kind: 'brand', id: 'citadel', name: 'Citadel', count: 1 }, { kind: 'brand', id: 'army-painter', name: 'Army Painter', count: 140 }, results.results[1]] })
    render(<SearchBox />)
    await user.type(screen.getByRole('combobox'), 'cit')
    const list = await screen.findByRole('listbox')
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'CitadelBrand, 1 colour',
      'Army PainterBrand, 140 colours',
      'Mephiston RedCitadel · Base',
    ])
    fireEvent.mouseDown(within(list).getAllByRole('option')[1]!)
    expect(nav.router.push).toHaveBeenLastCalledWith('/brands/army-painter')
    // Enter takes the first suggestion, which is the brand.
    await user.keyboard('{Enter}')
    expect(nav.router.push).toHaveBeenLastCalledWith('/brands/citadel')
  })

  it('goes to a paint chosen with the mouse, and closes on Escape and blur', async () => {
    const user = userEvent.setup()
    fetchResults()
    render(<SearchBox size="line" autoFocus />)
    const box = screen.getByRole('combobox')
    expect(box).toHaveFocus()
    await user.type(box, 'red')
    await screen.findByRole('listbox')
    const option = screen.getAllByRole('option')[1]!
    fireEvent.mouseEnter(option)
    expect(option).toHaveAttribute('aria-selected', 'true')
    fireEvent.mouseDown(option)
    expect(nav.router.push).toHaveBeenLastCalledWith('/paints/citadel-mephiston-red')

    // Choosing kept the focus in the box; the arrow key opens the list again.
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.tab()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('offers to submit a paint when nothing is found, and Enter does nothing then', async () => {
    const user = userEvent.setup()
    fetchResults({ results: [] })
    render(<SearchBox size="hero" />)
    await user.type(screen.getByRole('combobox'), 'zzz')
    const submit = await screen.findByRole('link', { name: 'Submit a paint' })
    expect(screen.getByRole('listbox')).toHaveTextContent('No paints found')
    await user.keyboard('{Enter}')
    expect(nav.router.push).not.toHaveBeenCalled()
    fireEvent.mouseDown(submit)
    expect(nav.router.push).toHaveBeenLastCalledWith('/submit')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('waits for typing to pause, cancels the last request, and clears when emptied', async () => {
    vi.useFakeTimers()
    const aborts: AbortSignal[] = []
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { signal: AbortSignal }) => (aborts.push(init.signal), { ok: true, json: async () => results })))
    render(<SearchBox size="compact" />)
    const box = screen.getByRole('combobox')
    fireEvent.change(box, { target: { value: 'r' } })
    fireEvent.change(box, { target: { value: 're' } })
    await act(async () => vi.advanceTimersByTime(150))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenLastCalledWith('/api/search?q=re&brands=1', expect.anything())
    fireEvent.change(box, { target: { value: 'red' } })
    expect(aborts[0]!.aborted).toBe(true)
    fireEvent.change(box, { target: { value: '  ' } })
    await act(async () => vi.advanceTimersByTime(500))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('keeps quiet when the search fails, and ignores a cancelled request', async () => {
    const user = userEvent.setup()
    fetchResults({}, false)
    render(<SearchBox />)
    const box = screen.getByRole('combobox')
    await user.type(box, 'a')
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.queryByRole('listbox')).toBeNull()

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    await user.type(box, 'b')
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
    await user.type(box, 'c')
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.queryByRole('option')).toBeNull()
  })

  it('opens the colour wheel from the dropper icon, and a colour chosen there goes in the box and lists the nearest paints', async () => {
    const user = userEvent.setup()
    fetchResults()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<SearchBox size="line" />)
    await user.click(screen.getByRole('button', { name: 'Pick a colour' }))
    const hex = screen.getByRole('textbox', { name: 'Hex colour' })
    expect(hex).toHaveValue('#ff0000')
    await user.clear(hex)
    await user.type(hex, '#9a1115')
    await user.click(screen.getByRole('button', { name: 'Find paints' }))
    const box = screen.getByRole('combobox')
    expect(box).toHaveValue('#9a1115')
    await waitFor(() => expect(box).toHaveFocus())
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenLastCalledWith('/api/search?q=%239a1115&brands=1', expect.anything()))
    expect(within(await screen.findByRole('listbox')).getAllByRole('option')).toHaveLength(3)
    // Opened again, the wheel starts from the colour in the box.
    await user.click(screen.getByRole('button', { name: 'Pick a colour' }))
    expect(screen.getByRole('textbox', { name: 'Hex colour' })).toHaveValue('#9a1115')
  })


  it('lets the dropper inside the wheel dialog set the colour, which is then searched for', async () => {
    const user = userEvent.setup()
    fetchResults()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    ;(window as { EyeDropper?: unknown }).EyeDropper = class {
      open = async () => ({ sRGBHex: '#9A1115' })
    }
    try {
      render(<SearchBox size="hero" />)
      await user.click(screen.getByRole('button', { name: 'Pick a colour' }))
      await user.click(screen.getByRole('button', { name: 'Pick from the screen' }))
      await waitFor(() => expect(screen.getByRole('textbox', { name: 'Hex colour' })).toHaveValue('#9a1115'))
      await user.click(screen.getByRole('button', { name: 'Find paints' }))
      const box = screen.getByRole('combobox')
      expect(box).toHaveValue('#9a1115')
      await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenLastCalledWith('/api/search?q=%239a1115&brands=1', expect.anything()))
      expect(within(await screen.findByRole('listbox')).getAllByRole('option')).toHaveLength(3)
    } finally {
      delete (window as { EyeDropper?: unknown }).EyeDropper
    }
  })
})

describe('MobileHeaderBar', () => {
  it('opens a search under the bar from the search icon, except on the home page', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [] }) })))
    const { rerender } = render(<MobileHeaderBar account={{ kind: 'guest' }} home={false} />)
    await user.click(screen.getByRole('button', { name: 'Search paints' }))
    expect(screen.getByRole('combobox')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Close search' })).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Close search' }))
    expect(screen.queryByRole('combobox')).toBeNull()
    rerender(<MobileHeaderBar account={{ kind: 'guest' }} home />)
    expect(screen.queryByRole('button', { name: 'Search paints' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument()
  })
})

describe('PaletteSlotMenu', () => {
  const items = (onSelect = vi.fn()): SlotMenuItem[] => [
    { label: 'Move left', phoneLabel: 'Move up', icon: <span>L</span>, phoneIcon: <span>U</span>, onSelect },
    { label: 'Remove', icon: <span>R</span>, onSelect, disabled: true },
    { label: 'Compare', icon: <span>C</span>, onSelect, phoneOnly: true },
  ]

  beforeEach(() => installMatchMedia(false))

  it('on phones: phone names and icons, the phone-only action, and closing after a choice', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<PaletteSlotMenu name="Mephiston Red" items={items(onSelect)} />)
    const button = screen.getByRole('button', { name: 'Options for Mephiston Red' })
    await user.click(button)
    const menu = screen.getByRole('menu', { name: 'Options for Mephiston Red' })
    expect(within(menu).getAllByRole('menuitem').map((b) => [b.getAttribute('aria-label'), b.textContent])).toEqual([
      ['Move up', 'U'],
      ['Remove', 'R'],
      ['Compare', 'C'],
    ])
    expect(within(menu).getByRole('menuitem', { name: 'Remove' })).toBeDisabled()
    await expectAccessible()
    await user.click(within(menu).getByRole('menuitem', { name: 'Move up' }))
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('on desktop: desktop names, no phone-only action, and it follows a resize', async () => {
    const user = userEvent.setup()
    installMatchMedia(true)
    render(<PaletteSlotMenu name="Red" items={items()} />)
    await user.click(screen.getByRole('button', { name: 'Options for Red' }))
    expect(screen.getAllByRole('menuitem').map((b) => [b.getAttribute('aria-label'), b.textContent])).toEqual([
      ['Move left', 'L'],
      ['Remove', 'R'],
    ])
    act(() => setDesktop(false))
    expect(screen.getAllByRole('menuitem').map((b) => b.getAttribute('aria-label'))).toEqual(['Move up', 'Remove', 'Compare'])
  })

  it('closes on Escape (focus back on the button), a click outside, or the button again; not on a click inside', async () => {
    const user = userEvent.setup()
    render(
      <>
        <PaletteSlotMenu name="Red" items={items()} />
        <p>Outside</p>
      </>,
    )
    const button = screen.getByRole('button', { name: 'Options for Red' })
    await user.click(button)
    await user.keyboard('a')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(button).toHaveFocus()
    await user.click(button)
    fireEvent.pointerDown(screen.getByRole('menu'))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByText('Outside'))
    expect(screen.queryByRole('menu')).toBeNull()
    await user.click(button)
    await user.click(button)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('useIsDesktop is false on the server', async () => {
    const { renderToString } = await import('react-dom/server')
    function Show() {
      return <span>{useIsDesktop() ? 'desktop' : 'phone'}</span>
    }
    installMatchMedia(true)
    expect(renderToString(<Show />)).toContain('phone')
  })
})
