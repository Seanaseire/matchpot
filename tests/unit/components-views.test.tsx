// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CollectionCheckButton, CollectionCheckProvider, CollectionCheckSummary, ColourOwnership } from '@/components/CollectionCheck'
import { Harmonies } from '@/components/Harmonies'
import { ImportPaintList } from '@/components/ImportPaintList'
import { PaintGrid } from '@/components/PaintGrid'
import { PublicPalette } from '@/components/PublicPalette'
import type { CollectionCheck } from '@/lib/collection-check'
import { lchToLab, type Harmony } from '@/lib/colour/harmony'
import type { SearchablePaint } from '@/lib/search'
import { addPaintsToCollection, checkPaintList, type CheckedLine } from '@/server/actions/collection'
import type { CollectionPaint } from '@/server/queries/collection'
import type { SavedPalette } from '@/server/queries/projects'

import { expectAccessible } from '../helpers/a11y'

vi.mock('@/server/actions/collection', () => ({ addPaintsToCollection: vi.fn(), checkPaintList: vi.fn() }))

function later<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const sp = (id: string, name: string, over: Partial<SearchablePaint> = {}): SearchablePaint => ({
  id, name, brand: 'vallejo', brandName: 'Vallejo', brandAliases: [], range: null, code: null, hex: '#336699', finish: 'matt', type: 'paint', containers: [], lab: lchToLab({ L: 40, C: 30, h: 250 }), ...over,
})

describe('Harmonies', () => {
  const harmonies: Harmony<SearchablePaint>[] = [
    {
      id: 'complementary',
      name: 'Complementary',
      description: 'The opposite colour.',
      picks: [{ target: lchToLab({ L: 40, C: 30, h: 70 }), paint: sp('vallejo-1', 'Flat Earth', { code: '70.983', hex: '#7B5B3E', type: 'wash', finish: 'metallic' }), distance: 3.14 }],
    },
    { id: 'triadic', name: 'Triadic', description: 'Three apart.', picks: [] },
  ]

  it('shows each harmony with a strip and its paints, linked, with how far each is from the ideal', async () => {
    render(<Harmonies harmonies={harmonies} baseHex="#9A1115" baseLabel="Mephiston Red" />)
    expect(screen.getByRole('heading', { name: 'Colour harmonies' })).toHaveClass('sr-only')
    expect(screen.getByRole('heading', { name: 'Complementary. The opposite colour.' })).toHaveAttribute('title', 'The opposite colour.')
    // Each card's strip starts with the base colour.
    expect(screen.getAllByTitle('Mephiston Red').map((s) => s.style.backgroundColor)).toEqual(['rgb(154, 17, 21)', 'rgb(154, 17, 21)'])
    expect(screen.getByRole('link', { name: 'Flat Earth, Vallejo 70.983. 3.1 off the ideal colour' })).toHaveAttribute('href', '/paints/vallejo-1')
    const row = screen.getAllByRole('link').find((a) => a.textContent?.includes('3.1 off'))!
    expect(row).toHaveTextContent('Flat EarthWashMetallicVallejo · 70.9833.1 off')
    expect(screen.getByRole('heading', { name: 'Triadic. Three apart.' })).toBeInTheDocument()
    await expectAccessible()
  })

  it('explains that a near-grey has none', () => {
    render(<Harmonies harmonies={null} baseHex="#808080" baseLabel="Grey" />)
    expect(screen.getByText(/close to grey/)).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('names a paint with no code by its brand', () => {
    const noCode: Harmony<SearchablePaint>[] = [{ ...harmonies[0]!, picks: [{ ...harmonies[0]!.picks[0]!, paint: sp('v2', 'Plain') }] }]
    render(<Harmonies harmonies={noCode} baseHex="#9A1115" baseLabel="Red" />)
    expect(screen.getByRole('link', { name: /^Plain, Vallejo\. / })).toBeInTheDocument()
  })
})

const check: CollectionCheck = {
  red: { owned: true },
  green: { owned: false, standIns: [{ id: 'g2', name: 'Moot Green', brandName: 'Citadel', code: null, hex: '#52B244', distance: 3.2 }, { id: 'g3', name: 'Lime', brandName: 'Vallejo', code: '70.827', hex: '#99CC33', distance: 6.5 }] },
  blue: { owned: false, standIns: [] },
}

describe('CollectionCheck', () => {
  it('is turned on by the button, then summarises and marks each colour', async () => {
    const user = userEvent.setup()
    render(
      <CollectionCheckProvider check={check}>
        <CollectionCheckButton />
        <CollectionCheckSummary className="mt-2" />
        {['red', 'green', 'blue', 'added-later'].map((id) => (
          <div key={id} data-testid={id}>
            <ColourOwnership paintId={id} background="#9A1115" />
          </div>
        ))}
      </CollectionCheckProvider>,
    )
    const button = screen.getByRole('button', { name: 'Check my paints' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(screen.getByTestId('red')).toBeEmptyDOMElement()
    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('You own 1 of 3 paints here.')
    expect(screen.getByRole('status')).toHaveClass('mt-2')
    expect(screen.getByTestId('red')).toHaveTextContent('Owned')
    const green = within(screen.getByTestId('green'))
    expect(green.getByText('Not owned')).toBeInTheDocument()
    expect(green.getByRole('link', { name: /^Moot Green.*very close$/ })).toHaveAttribute('title', 'Moot Green, Citadel: very close')
    expect(green.getByRole('link', { name: /^Lime/ })).toHaveAttribute('title', 'Lime, Vallejo 70.827: close')
    expect(screen.getByTestId('blue')).toHaveTextContent('Nothing close in your paints.')
    expect(screen.getByTestId('added-later')).toBeEmptyDOMElement()
    await expectAccessible()
  })

  it('suggests adding paints when nothing is owned or close, in the singular', async () => {
    const user = userEvent.setup()
    render(
      <CollectionCheckProvider check={{ blue: { owned: false, standIns: [] } }}>
        <CollectionCheckButton />
        <CollectionCheckSummary />
      </CollectionCheckProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Check my paints' }))
    expect(screen.getByRole('status')).toHaveTextContent('You own 0 of 1 paint here. Add paints to your collection')
    expect(screen.getByRole('link', { name: 'Add paints to your collection' })).toHaveAttribute('href', '/collection')
  })

  it('renders nothing without an account, or with nothing to check', () => {
    const { container, rerender } = render(
      <CollectionCheckProvider check={null}>
        <CollectionCheckButton />
        <CollectionCheckSummary />
        <ColourOwnership paintId="red" background="#9A1115" />
      </CollectionCheckProvider>,
    )
    expect(container).toBeEmptyDOMElement()
    rerender(
      <CollectionCheckProvider check={{}}>
        <CollectionCheckButton />
      </CollectionCheckProvider>,
    )
    expect(container).toBeEmptyDOMElement()
  })
})

describe('PublicPalette', () => {
  const palette: SavedPalette = {
    id: 'pa1',
    name: 'Armour',
    harmony: 'complementary',
    colours: [
      { id: 'red', name: 'Mephiston Red', brandName: 'Citadel', code: null, hex: '#9A1115', type: 'paint', finish: 'metallic' },
      { id: 'green', name: 'Caliban Green', brandName: 'Citadel', code: 'C1', hex: '#00401F', type: 'paint', finish: 'matt' },
    ],
    missing: 0,
    notes: { green: 'Two thin coats' },
  }

  it('shows the colours with their harmony, a link to the generator, and notes to read', async () => {
    const user = userEvent.setup()
    render(<PublicPalette palette={palette} />)
    const article = screen.getByRole('article', { name: 'Armour' })
    expect(article).toHaveTextContent('2 colours · Complementary')
    expect(screen.getByRole('link', { name: 'Open in generator' })).toHaveAttribute('href', '/palette?p=red,green')
    expect(screen.getByRole('link', { name: /Mephiston Red/ })).toHaveAttribute('href', '/paints/red')
    expect(screen.getByRole('link', { name: /Caliban Green/ })).toHaveTextContent('Citadel · C1')
    expect(screen.queryByRole('button', { name: 'Read the note on Mephiston Red' })).toBeNull()
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Read the note on Caliban Green' }))
    expect(screen.getByRole('dialog', { name: 'Note on Caliban Green' })).toHaveTextContent('Two thin coats')
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leaves out the harmony and the generator link when there is no harmony or only one colour', () => {
    render(<PublicPalette palette={{ ...palette, harmony: null, colours: palette.colours.slice(0, 1), notes: {} }} />)
    expect(screen.getByRole('article')).toHaveTextContent('1 colour')
    expect(screen.getByRole('article')).not.toHaveTextContent('·')
    expect(screen.queryByRole('link', { name: 'Open in generator' })).toBeNull()
  })
})

describe('PaintGrid', () => {
  const pool = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, name: `Paint ${i}`, brandName: 'Citadel', hex: `#${(i * 8).toString(16).padStart(2, '0')}6080` }))
  let resize: (() => void) | undefined

  beforeEach(() => {
    resize = undefined
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(fn: () => void) {
          resize = fn
        }
        // Browsers call it once on observe, with the first size.
        observe() {
          resize!()
        }
        disconnect() {}
      },
    )
  })

  /** Lays the grid out as CSS would: `cols` tracks of `rowH` px rows in a box `height` px tall. */
  function layout(cols: number, rowH: number, height: number) {
    const real = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      const s = real(el)
      if ((el as HTMLElement).className?.includes?.('auto-rows')) return { ...s, gridTemplateColumns: Array(cols).fill('100px').join(' '), gridAutoRows: `${rowH}px` } as CSSStyleDeclaration
      return s
    })
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
  }

  it('fills the box with tiles in a gradient, as many as the CSS grid holds', () => {
    layout(4, 50, 120)
    const { container } = render(<PaintGrid pool={pool} seed={1} />)
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
    const tiles = container.querySelectorAll('a')
    expect(tiles).toHaveLength(12) // 4 columns, 3 rows
    expect(tiles[0]).toHaveAttribute('tabindex', '-1')
    expect(tiles[0]!.getAttribute('title')).toMatch(/^Paint \d+, Citadel$/)
    expect(container.querySelectorAll('.line-clamp-2')).toHaveLength(12)
  })

  it('enlarges the tile under the pointer, with its name', () => {
    layout(3, 50, 50)
    const { container } = render(<PaintGrid pool={pool} seed={2} />)
    const tile = container.querySelector('a')!
    fireEvent.mouseEnter(tile)
    expect(tile).toHaveClass('scale-110')
    expect(container.querySelectorAll('span.scale-110')).toHaveLength(1)
    fireEvent.mouseLeave(tile)
    expect(tile).not.toHaveClass('scale-110')
  })

  it('works the size out from the window when the browser gives no grid tracks, and follows resizes', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(700)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100)
    vi.stubGlobal('innerWidth', 1000) // desktop: 7rem by 5rem tiles at 16px
    const { container } = render(<PaintGrid pool={pool} seed={3} />)
    expect(container.querySelectorAll('a')).toHaveLength(12) // floor(700/112)=6, ceil(100/80)=2
    vi.stubGlobal('innerWidth', 700) // sm: 5rem by 3.5rem
    act(() => resize!())
    expect(container.querySelectorAll('a')).toHaveLength(16) // 8 by 2
    vi.stubGlobal('innerWidth', 500) // phones: 4rem by 3rem
    act(() => window.dispatchEvent(new Event('resize')))
    expect(container.querySelectorAll('a')).toHaveLength(30) // 10 by 3 wants 30, the pool has 30
  })

  it('assumes 16px when the root font size cannot be read', () => {
    const real = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => (el === document.documentElement ? ({ ...real(el), fontSize: '' } as CSSStyleDeclaration) : real(el)))
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(128)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(0)
    vi.stubGlobal('innerWidth', 300)
    const { container } = render(<PaintGrid pool={pool} seed={4} />)
    expect(container.querySelectorAll('a')).toHaveLength(2) // 2 by 1 at least
  })
})

describe('ImportPaintList', () => {
  const paint = (id: string, name: string, range: string | null = 'Base'): CollectionPaint => ({ id, name, brandName: 'Citadel', range, code: null, hex: '#808080', type: 'paint', finish: 'matt' })
  const lines: CheckedLine[] = [
    { line: 2, text: 'Citadel Red', status: 'found', paint: paint('red', 'Red') },
    { line: 3, text: 'Citadel Blue', status: 'guessed', paint: paint('blue', 'Blue', null), others: 2 },
    { line: 4, text: 'Citadel Gren', status: 'suggested', paint: paint('green', 'Green'), likely: true },
    { line: 5, text: 'Citadel Yelow', status: 'suggested', paint: paint('yellow', 'Yellow', null), likely: false },
    { line: 6, text: 'Citadel Nope', status: 'not-found', reason: 'No Citadel paint called "Nope".' },
    { line: 7, text: 'Citadel Red again', status: 'found', paint: paint('red', 'Red') },
    { line: 8, text: 'Citadel Owned', status: 'found', paint: paint('owned', 'Owned') },
  ]

  /** The line that sums up the check, split across several elements. */
  const summary = () => screen.getByText(/ found$/).closest('p')!

  beforeEach(() => {
    vi.mocked(checkPaintList).mockReset()
    vi.mocked(addPaintsToCollection).mockReset()
  })

  it('checks a pasted list, explains each problem, and adds what was found and ticked', async () => {
    const user = userEvent.setup()
    vi.mocked(checkPaintList).mockResolvedValue({ ok: true, data: lines })
    const adding = later<{ ok: true; data: { added: number } }>()
    vi.mocked(addPaintsToCollection).mockReturnValue(adding.promise)
    const onAdded = vi.fn()
    render(<ImportPaintList brandNames={['Citadel']} have={new Set(['owned'])} onAdded={onAdded} />)
    const check = screen.getByRole('button', { name: 'Check list' })
    expect(check).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Or paste the list' }), 'brand,name')
    await expectAccessible()
    await user.click(check)
    expect(checkPaintList).toHaveBeenCalledWith('brand,name')
    await screen.findByText('4 found')
    expect(summary()).toHaveTextContent('4 found, 1 of them guessed, 2 with a suggestion, 1 not found. 1 already in your collection.')
    expect(screen.getByText(/Took/)).toHaveTextContent('Took Blue (no range). 2 other paints have that name; add a range to choose.')
    const green = screen.getByRole('checkbox', { name: 'Did you mean Citadel Green (Base)?' })
    expect(green).toBeChecked()
    const yellow = screen.getByRole('checkbox', { name: 'Did you mean Citadel Yellow?' })
    expect(yellow).not.toBeChecked()
    expect(screen.getByText('No Citadel paint called "Nope".')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add 3 paints' })).toBeEnabled()
    await user.click(yellow)
    await user.click(green)
    expect(screen.getByRole('button', { name: 'Add 3 paints' })).toBeInTheDocument()
    await user.click(green)
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Add 4 paints' }))
    expect(addPaintsToCollection).toHaveBeenCalledWith(['red', 'blue', 'green', 'yellow'])
    expect(screen.getByRole('button', { name: 'Adding…' })).toBeDisabled()
    await act(async () => adding.resolve({ ok: true, data: { added: 4 } }))
    expect(onAdded).toHaveBeenCalledWith([paint('red', 'Red'), paint('blue', 'Blue', null), paint('green', 'Green'), paint('yellow', 'Yellow', null)])
    expect(screen.getByRole('textbox', { name: 'Or paste the list' })).toHaveValue('')
  })

  it('reads a chosen file, says when nothing is new, and goes back', async () => {
    const user = userEvent.setup()
    vi.mocked(checkPaintList).mockResolvedValue({ ok: true, data: [{ line: 2, text: 'Citadel Owned', status: 'found', paint: paint('owned', 'Owned') }, { line: 3, text: 'x', status: 'guessed', paint: paint('one', 'One'), others: 1 }] })
    render(<ImportPaintList brandNames={[]} have={new Set(['owned', 'one'])} onAdded={() => {}} />)
    await user.upload(screen.getByLabelText('Choose a file'), new File(['brand,name\nCitadel,Owned'], 'list.csv', { type: 'text/csv' }))
    expect(checkPaintList).toHaveBeenCalledWith('brand,name\nCitadel,Owned')
    expect(await screen.findByRole('button', { name: 'Nothing new to add' })).toBeDisabled()
    expect(screen.getByText(/1 other paint has that name/)).toBeInTheDocument()
    expect(summary()).toHaveTextContent('2 found, 1 of them guessed. 2 already in your collection.')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('textbox', { name: 'Or paste the list' })).toHaveValue('brand,name\nCitadel,Owned')
    fireEvent.change(screen.getByLabelText('Choose a file'), { target: { files: [] } })
    expect(checkPaintList).toHaveBeenCalledTimes(1)
  })

  it('lists no problems when everything was found, in the singular', async () => {
    const user = userEvent.setup()
    vi.mocked(checkPaintList).mockResolvedValue({ ok: true, data: [lines[0]!] })
    render(<ImportPaintList brandNames={[]} have={new Set()} onAdded={() => {}} />)
    await user.type(screen.getByRole('textbox'), 'x')
    await user.click(screen.getByRole('button', { name: 'Check list' }))
    expect(await screen.findByRole('button', { name: 'Add 1 paint' })).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('shows errors from checking and adding, and says it is checking', async () => {
    const user = userEvent.setup()
    const checking = later<{ ok: false; error: string }>()
    vi.mocked(checkPaintList).mockReturnValueOnce(checking.promise).mockResolvedValueOnce({ ok: true, data: [lines[0]!] })
    vi.mocked(addPaintsToCollection).mockResolvedValue({ ok: false, error: 'A collection can hold at most 3000 paints.' })
    render(<ImportPaintList brandNames={[]} have={new Set()} onAdded={() => {}} />)
    await user.type(screen.getByRole('textbox'), 'x')
    await user.click(screen.getByRole('button', { name: 'Check list' }))
    expect(screen.getByRole('button', { name: 'Checking…' })).toBeDisabled()
    await act(async () => checking.resolve({ ok: false, error: 'A list can have at most 3000 paints.' }))
    expect(screen.getByRole('alert')).toHaveTextContent('A list can have at most 3000 paints.')
    await user.click(screen.getByRole('button', { name: 'Check list' }))
    await user.click(await screen.findByRole('button', { name: 'Add 1 paint' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A collection can hold at most 3000 paints.')
  })

  it('copies the instructions for an AI, with the brand names, and offers a template', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn<(t: string) => Promise<void>>(async () => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<ImportPaintList brandNames={['Citadel', 'Vallejo']} have={new Set()} onAdded={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Copy instructions for an AI' }))
    expect(writeText.mock.calls[0]![0]).toContain('Citadel, Vallejo')
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
    await act(async () => vi.advanceTimersByTime(2000))
    expect(screen.getByRole('button', { name: 'Copy instructions for an AI' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download a template' })).toHaveAttribute('download', 'matchpot-paints.csv')
  })
})
