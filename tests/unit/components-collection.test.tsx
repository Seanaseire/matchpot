// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CollectionView } from '@/components/CollectionView'
import { SavedPaletteCard } from '@/components/SavedPaletteCard'
import { addPaintsToCollection, addToCollection, checkPaintList, removeFromCollection } from '@/server/actions/collection'
import { deletePalette, renamePalette, setColourNote, setPalettePaints } from '@/server/actions/palettes'
import type { CollectionPaint } from '@/server/queries/collection'
import type { SavedColour, SavedPalette } from '@/server/queries/projects'

import { expectAccessible } from '../helpers/a11y'

vi.mock('@/server/actions/collection', () => ({ addToCollection: vi.fn(), removeFromCollection: vi.fn(), checkPaintList: vi.fn(), addPaintsToCollection: vi.fn() }))
vi.mock('@/server/actions/palettes', () => ({ deletePalette: vi.fn(), renamePalette: vi.fn(), setColourNote: vi.fn(), setPalettePaints: vi.fn() }))

const ok = { ok: true as const, data: undefined }
function later<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  for (const fn of [addToCollection, removeFromCollection, checkPaintList, addPaintsToCollection, deletePalette, renamePalette, setColourNote, setPalettePaints]) vi.mocked(fn).mockReset()
  vi.mocked(addToCollection).mockResolvedValue(ok)
  vi.mocked(removeFromCollection).mockResolvedValue(ok)
  vi.mocked(setPalettePaints).mockResolvedValue(ok)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const cp = (id: string, name: string, brandName: string, range: string | null, over: Partial<CollectionPaint> = {}): CollectionPaint => ({ id, name, brandName, range, code: null, hex: '#808080', type: 'paint', finish: 'matt', ...over })

describe('CollectionView', () => {
  const paints = [
    cp('c-base-1', 'Abaddon Black', 'Citadel', 'Base'),
    cp('c-base-2', 'Mephiston Red', 'Citadel', 'Base'),
    cp('c-shade', 'Nuln Oil', 'Citadel', 'Shade', { type: 'wash' }),
    cp('c-none', 'Plain', 'Citadel', null),
    cp('v-1', 'Flat Red', 'Vallejo', 'Model Color', { code: '70.957' }),
  ]

  it('lists paints by brand, filters them, and filters each brand by range', async () => {
    const user = userEvent.setup()
    render(<CollectionView initial={paints} missing={2} brandNames={['Citadel', 'Vallejo']} />)
    expect(screen.getByText('5 paints from 2 brands. Only you can see them.')).toBeInTheDocument()
    expect(screen.getByText('2 paints are no longer in the catalogue and are not shown.')).toBeInTheDocument()
    const citadel = within(screen.getByRole('region', { name: 'Citadel' }))
    expect(citadel.getByRole('heading', { name: 'Citadel, 4 paints' })).toBeInTheDocument()
    expect(citadel.getAllByRole('listitem')).toHaveLength(4)
    expect(citadel.getByRole('link', { name: /Plain/ })).toHaveTextContent('#808080')
    // Vallejo has one range, so no range toggles.
    expect(screen.queryByRole('group', { name: 'Filter Vallejo by range' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Vallejo, 1 paint' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Vallejo' })).getByRole('link')).toHaveTextContent('70.957 · Model Color')
    await expectAccessible()

    const ranges = within(citadel.getByRole('group', { name: 'Filter Citadel by range' }))
    expect(ranges.getAllByRole('button').map((b) => b.textContent)).toEqual(['Base 2', 'Other 1', 'Shade 1'])
    await user.click(ranges.getByRole('button', { name: 'Base 2' }))
    expect(ranges.getByRole('button', { name: 'Base 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(citadel.getAllByRole('listitem')).toHaveLength(2)
    expect(citadel.getByRole('heading', { name: 'Citadel, 4 paints' })).toBeInTheDocument()
    await user.click(ranges.getByRole('button', { name: 'Other 1' }))
    expect(citadel.getAllByRole('listitem')).toHaveLength(3)
    await user.click(ranges.getByRole('button', { name: 'Other 1' }))
    expect(citadel.getAllByRole('listitem')).toHaveLength(2)
    await user.click(ranges.getByRole('button', { name: 'Show all' }))
    expect(citadel.getAllByRole('listitem')).toHaveLength(4)

    // A range picked, then a text filter that leaves none in it.
    await user.click(ranges.getByRole('button', { name: 'Shade 1' }))
    const filter = screen.getByRole('searchbox', { name: 'Filter your collection' })
    await user.type(filter, 'black')
    expect(screen.getByText('None in those ranges.')).toBeInTheDocument()
    await user.clear(filter)
    await user.type(filter, 'red 70')
    expect(screen.queryByRole('region', { name: 'Citadel' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Vallejo' })).toBeInTheDocument()
    await user.clear(filter)
    await user.type(filter, 'zzz')
    expect(screen.getByText('No paints match that.')).toBeInTheDocument()
  })

  it('removes a paint at once, and puts it back with the reason when the save fails', async () => {
    const user = userEvent.setup()
    vi.mocked(removeFromCollection).mockResolvedValueOnce(ok).mockResolvedValueOnce({ ok: false, error: 'You need to be logged in with a username to do that.' })
    render(<CollectionView initial={paints.slice(0, 2)} missing={1} brandNames={[]} />)
    expect(screen.getByText('One paint is no longer in the catalogue and is not shown.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Abaddon Black from my collection' }))
    expect(removeFromCollection).toHaveBeenCalledWith('c-base-1')
    expect(screen.getByText('1 paint from 1 brand. Only you can see them.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove Mephiston Red from my collection' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You need to be logged in')
    expect(screen.getByRole('link', { name: /Mephiston Red/ })).toBeInTheDocument()
  })

  it('adds paints by search from the empty state, keeping the dialog open for more', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [{ kind: 'paint', id: 'v-9', name: 'Dark Blue', code: '70.930', brand: 'Vallejo', range: 'Model Color', hex: '#112244', type: 'paint', finish: 'matt' }, { kind: 'paint', id: 'a-1', name: 'Aqua', code: null, brand: 'Army Painter', range: null, hex: '#22AABB', type: 'paint', finish: 'matt' }] }) })))
    render(<CollectionView initial={[]} missing={0} brandNames={[]} />)
    expect(screen.getByText('The paints you own. Only you can see them.')).toBeInTheDocument()
    expect(screen.getByText('No paints yet')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Add paints' })[1]!)
    const dialog = screen.getByRole('dialog', { name: 'Add paints to my collection' })
    expect(within(dialog).getByRole('tab', { name: 'Search' })).toHaveAttribute('aria-selected', 'true')
    await user.type(within(dialog).getByRole('searchbox'), 'blue')
    await user.click(await within(dialog).findByRole('button', { name: /Dark Blue/ }))
    expect(addToCollection).toHaveBeenCalledWith('v-9')
    expect(within(dialog).getByRole('button', { name: /Dark Blue/ })).toHaveTextContent('In my collection')
    await user.click(within(dialog).getByRole('button', { name: /Aqua/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    // Sorted by brand, then name.
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Army Painter', 'Vallejo'])
  })

  it('imports a list from the second tab, and adds what was found', async () => {
    const user = userEvent.setup()
    vi.mocked(checkPaintList).mockResolvedValue({ ok: true, data: [{ line: 2, text: 'Citadel Nuln Oil', status: 'found', paint: cp('c-shade', 'Nuln Oil', 'Citadel', 'Shade') }] })
    vi.mocked(addPaintsToCollection).mockResolvedValue({ ok: true, data: { added: 1 } })
    render(<CollectionView initial={[paints[1]!]} missing={0} brandNames={['Citadel']} />)
    await user.click(screen.getByRole('button', { name: 'Add paints' }))
    await user.click(screen.getByRole('tab', { name: 'Import a list' }))
    await user.type(screen.getByRole('textbox', { name: 'Or paste the list' }), 'brand,name')
    await user.click(screen.getByRole('button', { name: 'Check list' }))
    await user.click(await screen.findByRole('button', { name: 'Add 1 paint' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(within(screen.getByRole('region', { name: 'Citadel' })).getAllByRole('listitem').map((li) => li.textContent?.slice(0, 8))).toEqual(['Mephisto', 'Nuln Oil'])
    // Reopened, it starts on Search again.
    await user.click(screen.getByRole('button', { name: 'Add paints' }))
    expect(screen.getByRole('tab', { name: 'Search' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Import a list' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await user.click(screen.getByRole('button', { name: 'Add paints' }))
    expect(screen.getByRole('tab', { name: 'Search' })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('SavedPaletteCard', () => {
  const colour = (id: string, name: string, hex: string, code: string | null = null): SavedColour => ({ id, name, brandName: 'Citadel', code, hex, type: 'paint', finish: 'matt' })
  const red = colour('red', 'Mephiston Red', '#9A1115')
  const green = colour('green', 'Caliban Green', '#00401F', 'C1')
  const blue = colour('blue', 'Macragge Blue', '#0D407F')
  const palette = (over: Partial<SavedPalette> = {}): SavedPalette => ({ id: 'pa1', name: 'Armour', harmony: 'triadic', colours: [red, green, blue], missing: 0, notes: { green: 'Cloaks' }, ...over })

  it('shows the colours, the harmony and a generator link, and reorders and removes them while editing', async () => {
    const user = userEvent.setup()
    render(<SavedPaletteCard palette={palette()} />)
    const card = screen.getByRole('article', { name: 'Armour' })
    expect(card).toHaveTextContent('3 colours · Triadic')
    expect(screen.getByRole('link', { name: 'Open in generator' })).toHaveAttribute('href', '/palette?p=red,green,blue&h=triadic&saved=pa1')
    expect(screen.getByRole('link', { name: /Caliban Green/ })).toHaveTextContent('Citadel · C1')
    expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit colours' }))
    expect(screen.getByRole('button', { name: 'Edit colours' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Move Mephiston Red earlier' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Move Macragge Blue later' })).toBeDisabled()
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Move Mephiston Red later' }))
    expect(setPalettePaints).toHaveBeenLastCalledWith({ id: 'pa1', paintIds: ['green', 'red', 'blue'] })
    await user.click(screen.getByRole('button', { name: 'Move Macragge Blue earlier' }))
    expect(setPalettePaints).toHaveBeenLastCalledWith({ id: 'pa1', paintIds: ['green', 'blue', 'red'] })
    await user.click(screen.getByRole('button', { name: 'Remove Mephiston Red' }))
    expect(setPalettePaints).toHaveBeenLastCalledWith({ id: 'pa1', paintIds: ['green', 'blue'] })
    expect(card).toHaveTextContent('2 colours')
    // At the minimum, colours cannot be removed.
    expect(screen.getByRole('button', { name: 'Remove Caliban Green' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Edit colours' }))
    expect(screen.queryByRole('button', { name: /^Remove / })).toBeNull()
  })

  it('puts the colours back and says why when a save fails, and adds a paint by search', async () => {
    const user = userEvent.setup()
    vi.mocked(setPalettePaints).mockResolvedValueOnce({ ok: false, error: 'A colour is not in the catalogue.' }).mockResolvedValue(ok)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ results: [{ kind: 'paint', id: 'yellow', name: 'Averland Sunset', code: null, brand: 'Citadel', range: 'Base', hex: '#FBB81C', type: 'paint', finish: 'matt' }] }) })))
    render(<SavedPaletteCard palette={palette()} />)
    await user.click(screen.getByRole('button', { name: 'Edit colours' }))
    await user.click(screen.getByRole('button', { name: 'Move Mephiston Red later' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A colour is not in the catalogue.')
    expect(screen.getAllByRole('link', { name: /Mephiston Red|Caliban Green|Macragge Blue/ })[0]).toHaveTextContent('Mephiston Red')

    await user.click(screen.getByRole('button', { name: 'Add a paint' }))
    await user.type(screen.getByRole('searchbox'), 'sun')
    await user.click(await screen.findByRole('button', { name: /Averland Sunset/ }))
    expect(setPalettePaints).toHaveBeenLastCalledWith({ id: 'pa1', paintIds: ['red', 'green', 'blue', 'yellow'] })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('cannot add past 10 colours', async () => {
    const user = userEvent.setup()
    const ten = Array.from({ length: 10 }, (_, i) => colour(`c${i}`, `Colour ${i}`, '#808080'))
    render(<SavedPaletteCard palette={palette({ colours: ten, notes: {}, harmony: null })} />)
    expect(screen.getByRole('article')).toHaveTextContent('10 colours')
    expect(screen.getByRole('article')).not.toHaveTextContent('·')
    await user.click(screen.getByRole('button', { name: 'Edit colours' }))
    expect(screen.getByRole('button', { name: 'A palette holds at most 10 colours' })).toBeDisabled()
  })

  it('reads, adds and saves notes on a colour', async () => {
    const user = userEvent.setup()
    vi.mocked(setColourNote).mockResolvedValueOnce({ ok: false, error: 'That colour is no longer in this palette.' }).mockResolvedValue(ok)
    render(<SavedPaletteCard palette={palette()} />)
    await user.click(screen.getByRole('button', { name: 'Read the note on Caliban Green' }))
    expect(screen.getByRole('dialog', { name: 'Note on Caliban Green' })).toHaveTextContent('Citadel · C1')
    expect(screen.getByRole('dialog')).toHaveTextContent('Cloaks')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    await user.click(screen.getByRole('button', { name: 'Add a note to Mephiston Red' }))
    await user.type(screen.getByRole('textbox', { name: 'Note' }), ' Base coat ')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That colour is no longer in this palette.')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(setColourNote).toHaveBeenLastCalledWith({ paletteId: 'pa1', paintId: 'red', note: ' Base coat ' })
    expect(screen.getByRole('button', { name: 'Read the note on Mephiston Red' })).toBeInTheDocument()
  })

  it('renames and deletes the palette', async () => {
    const user = userEvent.setup()
    vi.mocked(renamePalette).mockResolvedValueOnce({ ok: false, error: 'Give the palette a name.' }).mockResolvedValue(ok)
    const deleting = later<{ ok: false; error: string }>()
    vi.mocked(deletePalette).mockReturnValue(deleting.promise)
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    render(<SavedPaletteCard palette={palette()} />)
    await user.click(screen.getByRole('button', { name: 'Rename palette' }))
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Give the palette a name.')
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(renamePalette).toHaveBeenLastCalledWith({ id: 'pa1', name: 'Armour' })

    await user.click(screen.getByRole('button', { name: 'Delete palette' }))
    expect(deletePalette).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete palette' }))
    expect(deletePalette).toHaveBeenCalledWith({ id: 'pa1' })
    expect(screen.getByRole('button', { name: 'Delete palette' })).toBeDisabled()
    await act(async () => deleting.resolve({ ok: false, error: 'That could not be found.' }))
    expect(screen.getByRole('alert')).toHaveTextContent('That could not be found.')
  })

  it('says how many paints were retired, opens the generator from what is left, and takes a newer copy from the server', () => {
    const { rerender } = render(<SavedPaletteCard palette={palette({ colours: [red], missing: 1, harmony: 'triadic' })} />)
    expect(screen.getByText('One paint is no longer in the catalogue and is not shown.')).toBeInTheDocument()
    expect(screen.getByRole('article')).toHaveTextContent('1 colour')
    expect(screen.getByRole('link', { name: 'Open in generator' })).toHaveAttribute('href', '/palette?h=triadic&from=red')
    rerender(<SavedPaletteCard palette={palette({ colours: [], missing: 3, harmony: null })} />)
    expect(screen.getByText('3 paints are no longer in the catalogue and are not shown.')).toBeInTheDocument()
    expect(screen.getByText('No colours left.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open in generator' })).toHaveAttribute('href', '/palette')
    rerender(<SavedPaletteCard palette={palette({ colours: [red], harmony: null, notes: {} })} />)
    expect(screen.getByRole('link', { name: 'Open in generator' })).toHaveAttribute('href', '/palette?h=any&from=red')
  })
})
