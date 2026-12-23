// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AddToPaletteButton, type AddPaint } from '@/components/AddToPaletteButton'
import { NewPaletteButton } from '@/components/NewPaletteButton'
import { NewProjectButton, ProjectControls } from '@/components/ProjectControls'
import { SavePaletteButton, type Saver } from '@/components/SavePaletteButton'
import { addPaintToPalette, createProject, deleteProject, renameProject, savePalette, updatePalette } from '@/server/actions/palettes'

import { expectAccessible } from '../helpers/a11y'
import { nav } from '../helpers/navigation'

// Server actions are requests to the server from the browser, so here they are stand-ins.
vi.mock('@/server/actions/palettes', () => ({
  addPaintToPalette: vi.fn(),
  createProject: vi.fn(),
  deleteProject: vi.fn(),
  renameProject: vi.fn(),
  savePalette: vi.fn(),
  updatePalette: vi.fn(),
}))

function later<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  for (const fn of [addPaintToPalette, createProject, deleteProject, renameProject, savePalette, updatePalette]) vi.mocked(fn).mockReset()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Search results for PaintSearch: `n` paints. */
const searchFinds = (n: number) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ results: Array.from({ length: n }, (_, i) => ({ kind: 'paint', id: `p${i}`, name: `Paint ${i}`, code: null, brand: 'Citadel', range: null, hex: '#808080', type: 'paint', finish: 'matt' })) }),
    })),
  )

describe('NewPaletteButton', () => {
  it('names a palette, picks its paints by search, and creates it in the project', async () => {
    const user = userEvent.setup()
    searchFinds(3)
    const creating = later<{ ok: true; data: { projectId: string; projectName: string; paletteId: string } }>()
    vi.mocked(savePalette).mockReturnValue(creating.promise)
    render(<NewPaletteButton projectId="pr1" projectName="Cadians" />)
    await user.click(screen.getByRole('button', { name: 'New palette' }))
    const dialog = screen.getByRole('dialog', { name: 'New palette in Cadians' })
    expect(within(dialog).getByRole('textbox', { name: 'Palette name' })).toHaveValue('New palette')
    expect(dialog).toHaveTextContent('Search below and pick at least 2 paints.')
    expect(within(dialog).getByRole('link', { name: 'Use the generator instead' })).toHaveAttribute('href', '/palette?project=pr1')
    const create = within(dialog).getByRole('button', { name: 'Pick 2 more' })
    expect(create).toBeDisabled()
    await user.type(within(dialog).getByRole('searchbox'), 'paint')
    await user.click(await within(dialog).findByRole('button', { name: /^Paint 0/ }))
    expect(within(dialog).getByRole('button', { name: 'Pick 1 more' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: /^Paint 1/ }))
    await user.click(within(dialog).getByRole('button', { name: /^Paint 2/ }))
    expect(dialog).toHaveTextContent('(3 of 10)')
    expect(within(dialog).getByRole('button', { name: /^Paint 0/ })).toHaveTextContent('Picked')
    await user.click(within(dialog).getByRole('button', { name: 'Remove Paint 2' }))
    expect(dialog).toHaveTextContent('(2 of 10)')
    await expectAccessible()
    await user.click(within(dialog).getByRole('button', { name: 'Create' }))
    expect(savePalette).toHaveBeenCalledWith({ name: 'New palette', paintIds: ['p0', 'p1'], harmony: null, to: { projectId: 'pr1' } })
    expect(within(dialog).getByRole('button', { name: 'Creating…' })).toBeDisabled()
    await act(async () => creating.resolve({ ok: true, data: { projectId: 'pr1', projectName: 'Cadians', paletteId: 'pa1' } }))
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('stops the search at 10 colours, shows an error, and cancels', async () => {
    const user = userEvent.setup()
    searchFinds(10)
    vi.mocked(savePalette).mockResolvedValue({ ok: false, error: 'A project can hold at most 50 palettes.' })
    render(<NewPaletteButton projectId="pr1" projectName="Cadians" />)
    await user.click(screen.getByRole('button', { name: 'New palette' }))
    await user.type(screen.getByRole('searchbox'), 'paint')
    await screen.findByRole('button', { name: /^Paint 9/ })
    for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Paint ${i}`) }))
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.getByText('A palette holds at most 10 colours.')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Palette name' }))
    await user.type(screen.getByRole('textbox', { name: 'Palette name' }), 'Full')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A project can hold at most 50 palettes.')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('SavePaletteButton', () => {
  const props = { paintIds: ['a', 'b'], hexes: ['#ff0000', '#00ff00'], harmony: 'complementary', defaultName: 'Complementary palette' }
  const account = (over: Partial<Extract<Saver, { kind: 'account' }>> = {}): Saver => ({ kind: 'account', projects: [{ id: 'pr1', name: 'Cadians' }, { id: 'pr2', name: 'Krieg' }], editing: null, ...over })

  it('links visitors to log in and new accounts to finish signing up', () => {
    const { rerender } = render(<SavePaletteButton saver={{ kind: 'guest' }} {...props} />)
    expect(screen.getByRole('link', { name: 'Save' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link')).toHaveAttribute('title', 'Log in to save palettes')
    rerender(<SavePaletteButton saver={{ kind: 'incomplete' }} {...props} look="text" />)
    expect(screen.getByRole('link', { name: 'Save' })).toHaveAttribute('href', '/welcome')
    expect(screen.getByText('Save')).toHaveClass('max-sm:sr-only')
  })

  it('saves to a chosen project, then offers to open it', async () => {
    const user = userEvent.setup()
    const saving = later<{ ok: true; data: { projectId: string; projectName: string; paletteId: string } }>()
    vi.mocked(savePalette).mockReturnValue(saving.promise)
    render(<SavePaletteButton saver={account({ projectId: 'pr2' })} {...props} />)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('title', 'Save this palette to a project')
    await user.click(button)
    const dialog = screen.getByRole('dialog', { name: 'Save palette' })
    expect(within(dialog).getByRole('textbox', { name: 'Palette name' })).toHaveFocus()
    expect(within(dialog).getByRole('combobox', { name: 'Project' })).toHaveValue('pr2')
    await expectAccessible()
    await user.type(within(dialog).getByRole('textbox', { name: 'Palette name' }), '!')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(savePalette).toHaveBeenCalledWith({ name: 'Complementary palette!', paintIds: ['a', 'b'], harmony: 'complementary', to: { projectId: 'pr2' } })
    expect(within(dialog).getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await act(async () => saving.resolve({ ok: true, data: { projectId: 'pr2', projectName: 'Krieg', paletteId: 'pa9' } }))
    expect(screen.getByRole('dialog', { name: 'Palette saved' })).toHaveTextContent('Saved to Krieg. Only you can see it.')
    expect(screen.getByRole('link', { name: 'Open project' })).toHaveAttribute('href', '/projects/pr2')
    expect(nav.router.refresh).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Keep going' }))
    // Later saves go over the palette just made.
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('title', 'Save over Complementary palette!')
  })

  it('saves over the palette it was opened from, or as a new one, and shows errors', async () => {
    const user = userEvent.setup()
    vi.mocked(updatePalette).mockResolvedValueOnce({ ok: false, error: 'That could not be found.' })
    vi.mocked(savePalette).mockResolvedValue({ ok: true, data: { projectId: 'pr1', projectName: 'Cadians', paletteId: 'new' } })
    render(<SavePaletteButton saver={account({ editing: { id: 'pa1', name: 'Armour', projectName: 'Cadians' } })} {...props} look="text" />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Saves over Armour in Cadians.')
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Palette name' })).toHaveValue('Armour')
    // The dialog has its own Save, besides the one that opened it.
    const dialogSave = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' })
    await user.click(dialogSave())
    expect(updatePalette).toHaveBeenCalledWith({ id: 'pa1', name: 'Armour', paintIds: ['a', 'b'], harmony: 'complementary' })
    expect(await screen.findByRole('alert')).toHaveTextContent('That could not be found.')

    await user.click(screen.getByRole('button', { name: 'Save as new' }))
    expect(screen.getByRole('textbox', { name: 'Palette name' })).toHaveValue('Armour copy')
    expect(screen.getByRole('combobox', { name: 'Project' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save over Armour' }))
    expect(screen.getByRole('textbox', { name: 'Palette name' })).toHaveValue('Armour')
    await user.click(screen.getByRole('button', { name: 'Save as new' }))
    await user.click(dialogSave())
    expect(savePalette).toHaveBeenCalledWith(expect.objectContaining({ name: 'Armour copy', to: { projectId: 'pr1' } }))
    await screen.findByRole('dialog', { name: 'Palette saved' })
  })

  it('cannot save an empty palette, cancels, and picks a project again if the chosen one went', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<SavePaletteButton saver={account()} {...props} paintIds={[]} />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    rerender(<SavePaletteButton saver={account()} {...props} />)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Project' }), '__new__')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('combobox', { name: 'Project' })).toHaveValue('pr1')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Project' }), 'pr2')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('combobox', { name: 'Project' })).toHaveValue('pr2')
  })
})

describe('AddToPaletteButton', () => {
  const paint: AddPaint = { id: 'red', name: 'Mephiston Red', hex: '#9A1115', complement: { name: 'Caliban Green', hex: '#00401F' } }
  const projects = [
    {
      id: 'pr1',
      name: 'Cadians',
      palettes: [
        { id: 'pa1', name: 'Armour', paintIds: ['x', 'y'], hexes: ['#111111', '#222222'] },
        { id: 'pa2', name: 'Has it', paintIds: ['red', 'y'], hexes: ['#9A1115', '#222222'] },
        { id: 'pa3', name: 'Full one', paintIds: Array.from({ length: 10 }, (_, i) => `f${i}`), hexes: [] },
      ],
    },
    { id: 'pr2', name: 'Empty project', palettes: [] },
  ]

  it('links visitors to log in', () => {
    const { rerender } = render(<AddToPaletteButton adder={{ kind: 'guest' }} paint={paint} />)
    expect(screen.getByRole('link', { name: 'Add to palette' })).toHaveAttribute('href', '/login')
    rerender(<AddToPaletteButton adder={{ kind: 'incomplete' }} paint={paint} className="custom" />)
    expect(screen.getByRole('link', { name: 'Add to palette' })).toHaveAttribute('href', '/welcome')
    expect(screen.getByRole('link')).toHaveClass('custom')
  })

  it('adds the paint to a saved palette, marking ones that have it or are full', async () => {
    const user = userEvent.setup()
    const adding = later<{ ok: true; data: { projectId: string; paletteName: string } }>()
    vi.mocked(addPaintToPalette).mockReturnValue(adding.promise)
    render(<AddToPaletteButton adder={{ kind: 'account', projects }} paint={paint} />)
    await user.click(screen.getByRole('button', { name: 'Add to palette' }))
    const dialog = screen.getByRole('dialog', { name: 'Add Mephiston Red to a palette' })
    expect(within(dialog).getByRole('heading', { name: 'Cadians' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('heading', { name: 'Empty project' })).toBeNull()
    expect(within(dialog).getByRole('button', { name: /Has it/ })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: /Has it/ })).toHaveTextContent('Already in this palette')
    expect(within(dialog).getByRole('button', { name: /Full one/ })).toHaveTextContent('Full')
    expect(within(dialog).getByRole('button', { name: /Armour/ })).toHaveTextContent('2 of 10')
    await expectAccessible()
    await user.click(within(dialog).getByRole('button', { name: /Armour/ }))
    expect(addPaintToPalette).toHaveBeenCalledWith({ paintId: 'red', to: { paletteId: 'pa1' } })
    expect(within(dialog).getByRole('button', { name: /Armour/ })).toBeDisabled()
    await act(async () => adding.resolve({ ok: true, data: { projectId: 'pr1', paletteName: 'Armour' } }))
    expect(screen.getByRole('dialog', { name: 'Added' })).toHaveTextContent('Mephiston Red is in Armour.')
    expect(screen.getByRole('link', { name: 'Open project' })).toHaveAttribute('href', '/projects/pr1')
    expect(nav.router.refresh).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    // Reopened before the page refreshes: Armour already has it.
    await user.click(screen.getByRole('button', { name: 'Add to palette' }))
    expect(screen.getByRole('button', { name: /Armour/ })).toHaveTextContent('Already in this palette')
  })

  it('starts a new palette with the paint and its complement, and goes back to the list', async () => {
    const user = userEvent.setup()
    vi.mocked(addPaintToPalette).mockResolvedValueOnce({ ok: false, error: 'That palette is full.' }).mockResolvedValueOnce({ ok: false, error: 'No second colour.' }).mockResolvedValueOnce({ ok: true, data: { projectId: 'pr2', paletteName: 'Reds' } })
    render(<AddToPaletteButton adder={{ kind: 'account', projects }} paint={paint} />)
    await user.click(screen.getByRole('button', { name: 'Add to palette' }))
    await user.click(screen.getByRole('button', { name: /Armour/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That palette is full.')
    await user.click(screen.getByRole('button', { name: 'New palette' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Starts with Mephiston Red and its complementary colour, Caliban Green.')
    const name = screen.getByRole('textbox', { name: 'Palette name' })
    expect(name).toHaveValue('Mephiston Red palette')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'New palette' }))
    await user.clear(screen.getByRole('textbox', { name: 'Palette name' }))
    await user.type(screen.getByRole('textbox', { name: 'Palette name' }), 'Reds')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Project' }), 'pr2')
    await user.click(screen.getByRole('button', { name: 'Make palette' }))
    expect(addPaintToPalette).toHaveBeenLastCalledWith({ paintId: 'red', to: { name: 'Reds', in: { projectId: 'pr2' } } })
    expect(await screen.findByRole('alert')).toHaveTextContent('No second colour.')
    await user.click(screen.getByRole('button', { name: 'Make palette' }))
    expect(await screen.findByRole('dialog', { name: 'Added' })).toHaveTextContent('Mephiston Red is in Reds.')
  })

  it('with no palettes yet goes straight to a new one, without a complement when there is none', async () => {
    const user = userEvent.setup()
    const making = later<{ ok: true; data: { projectId: string; paletteName: string } }>()
    vi.mocked(addPaintToPalette).mockReturnValue(making.promise)
    render(<AddToPaletteButton adder={{ kind: 'account', projects: [] }} paint={{ ...paint, complement: null }} />)
    await user.click(screen.getByRole('button', { name: 'Add to palette' }))
    expect(screen.queryByText(/Starts with/)).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Project' })).toHaveValue('My project')
    await user.click(screen.getByRole('button', { name: 'Make palette' }))
    expect(addPaintToPalette).toHaveBeenCalledWith({ paintId: 'red', to: { name: 'Mephiston Red palette', in: { newProjectName: 'My project' } } })
    expect(screen.getByRole('button', { name: 'Adding…' })).toBeDisabled()
    await act(async () => making.resolve({ ok: true, data: { projectId: 'p', paletteName: 'x' } }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: 'Add to palette' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('NewProjectButton and ProjectControls', () => {
  it('creates a project and opens it, from the button or the card', async () => {
    const user = userEvent.setup()
    vi.mocked(createProject).mockResolvedValueOnce({ ok: false, error: 'You can have at most 100 projects.' }).mockResolvedValueOnce({ ok: true, data: { id: 'pr9' } })
    const { rerender } = render(<NewProjectButton />)
    await user.click(screen.getByRole('button', { name: 'New project' }))
    await user.type(screen.getByRole('textbox', { name: 'Project name' }), 'Orks')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You can have at most 100 projects.')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(nav.router.push).toHaveBeenCalledWith('/projects/pr9'))
    rerender(<NewProjectButton variant="card" />)
    expect(screen.getByRole('button', { name: 'New project' })).toHaveClass('border-dashed')
    await user.click(screen.getByRole('button', { name: 'New project' }))
    expect(screen.getByRole('dialog', { name: 'New project' })).toBeInTheDocument()
  })

  it('renames a project, and deletes it after a confirm that counts its palettes', async () => {
    const user = userEvent.setup()
    vi.mocked(renameProject).mockResolvedValueOnce({ ok: false, error: 'Give the project a name.' }).mockResolvedValueOnce({ ok: true, data: undefined })
    const deleting = later<{ ok: true; data: undefined }>()
    vi.mocked(deleteProject).mockReturnValue(deleting.promise)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    render(<ProjectControls id="pr1" name="Cadians" paletteCount={3} actions={<button type="button">Share</button>} />)
    expect(screen.getByRole('heading', { name: 'Cadians' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Rename project' }))
    expect(screen.getByRole('textbox', { name: 'Project name' })).toHaveValue('Cadians')
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Give the project a name.')
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(renameProject).toHaveBeenLastCalledWith({ id: 'pr1', name: 'Cadians' })

    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(confirm).toHaveBeenLastCalledWith('Delete Cadians and its 3 palettes? This cannot be undone.')
    expect(deleteProject).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(deleteProject).toHaveBeenCalledWith({ id: 'pr1' })
    expect(screen.getByRole('button', { name: 'Delete project' })).toBeDisabled()
    await act(async () => deleting.resolve({ ok: true, data: undefined }))
    expect(nav.router.push).toHaveBeenCalledWith('/projects')
  })

  it('words the confirm for one palette or none, and shows a failed delete', async () => {
    const user = userEvent.setup()
    vi.mocked(deleteProject).mockResolvedValue({ ok: false, error: 'That could not be found.' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { rerender } = render(<ProjectControls id="pr1" name="One" paletteCount={1} />)
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(confirm).toHaveBeenLastCalledWith('Delete One and its palette? This cannot be undone.')
    expect(await screen.findByRole('alert')).toHaveTextContent('That could not be found.')
    rerender(<ProjectControls id="pr1" name="None" paletteCount={0} />)
    await user.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(confirm).toHaveBeenLastCalledWith('Delete None? This cannot be undone.')
  })
})
