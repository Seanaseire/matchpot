// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CollectionToggle } from '@/components/CollectionToggle'
import { DeleteAccount } from '@/components/DeleteAccount'
import { NameDialog } from '@/components/NameDialog'
import { ProjectDescription } from '@/components/ProjectDescription'
import { initialProjectChoice, NEW_PROJECT, ProjectField, toDestination, type ProjectChoice } from '@/components/ProjectField'
import { THEME_STORAGE_KEY, ThemeToggle } from '@/components/ThemeToggle'
import { UsernameForm } from '@/components/UsernameForm'
import { addToCollection, removeFromCollection } from '@/server/actions/collection'
import { setProjectDescription } from '@/server/actions/palettes'
import { deleteAccount, setUsernameAction } from '@/server/actions/user'

import { expectAccessible } from '../helpers/a11y'

// Server actions are requests to the server from the browser, so here they are stand-ins.
vi.mock('@/server/actions/user', () => ({ setUsernameAction: vi.fn(), deleteAccount: vi.fn() }))
vi.mock('@/server/actions/collection', () => ({ addToCollection: vi.fn(), removeFromCollection: vi.fn() }))
vi.mock('@/server/actions/palettes', () => ({ setProjectDescription: vi.fn() }))

const ok = { ok: true as const, data: undefined }

beforeEach(() => {
  vi.mocked(setUsernameAction).mockReset()
  vi.mocked(deleteAccount).mockReset()
  vi.mocked(addToCollection).mockReset().mockResolvedValue(ok)
  vi.mocked(removeFromCollection).mockReset().mockResolvedValue(ok)
  vi.mocked(setProjectDescription).mockReset().mockResolvedValue(ok)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.documentElement.classList.remove('dark')
})

describe('ThemeToggle', () => {
  it('switches between light and dark, saves the choice, and shows the other theme’s icon', async () => {
    const user = userEvent.setup()
    // Node's own localStorage shadows jsdom's here, so give the page a plain stand-in.
    const set = vi.fn()
    vi.stubGlobal('localStorage', { setItem: set, getItem: () => null })
    render(<ThemeToggle />)
    const button = screen.getByRole('button', { name: 'Switch to dark theme' })
    await user.click(button)
    expect(document.documentElement).toHaveClass('dark')
    expect(set).toHaveBeenLastCalledWith(THEME_STORAGE_KEY, 'dark')
    expect(await screen.findByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }))
    expect(document.documentElement).not.toHaveClass('dark')
    expect(set).toHaveBeenLastCalledWith(THEME_STORAGE_KEY, 'light')
    await expectAccessible()
  })

  it('says "light" when rendered on the server, whatever the browser has', () => {
    document.documentElement.classList.add('dark')
    expect(renderToString(<ThemeToggle />)).toContain('Switch to dark theme')
  })

  it('has bare and menu forms, and still switches when storage is blocked', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('localStorage', {
      setItem: () => {
        throw new Error('blocked')
      },
    })
    const { rerender } = render(<ThemeToggle display="bare" />)
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toHaveClass('size-9')
    rerender(<ThemeToggle display="menu" />)
    const row = screen.getByRole('button', { name: 'Dark theme' })
    await user.click(row)
    expect(document.documentElement).toHaveClass('dark')
    expect(await screen.findByRole('button', { name: 'Light theme' })).toBeInTheDocument()
    rerender(<ThemeToggle variant="floating" />)
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toHaveClass('bg-white')
  })
})

describe('NameDialog', () => {
  it('starts from the given name, and closes when the save works', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const onSubmit = vi.fn(async () => null)
    render(<NameDialog open onClose={onClose} title="Rename project" label="Name" initial="Cadians" submitLabel="Rename" onSubmit={onSubmit} />)
    const field = screen.getByRole('textbox', { name: 'Name' })
    expect(field).toHaveValue('Cadians')
    expect(field).toHaveFocus()
    await user.clear(field)
    await user.type(field, 'Krieg')
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    expect(onSubmit).toHaveBeenCalledWith('Krieg')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    await expectAccessible()
  })

  it('shows the error and stays open, and cancels', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    let finish!: (v: string) => void
    const onSubmit = vi.fn(() => new Promise<string | null>((r) => (finish = r)))
    render(<NameDialog open onClose={onClose} title="New project" label="Name" initial="" submitLabel="Create" onSubmit={onSubmit} />)
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Mine')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await act(async () => finish('You can have at most 100 projects.'))
    expect(screen.getByRole('alert')).toHaveTextContent('You can have at most 100 projects.')
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('renders no form while closed', () => {
    render(<NameDialog open={false} onClose={() => {}} title="T" label="Name" initial="" submitLabel="Go" onSubmit={async () => null} />)
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('ProjectField', () => {
  function Harness({ projects }: { projects: Array<{ id: string; name: string }> }) {
    const [value, setValue] = useState<ProjectChoice>(initialProjectChoice(projects))
    return (
      <>
        <ProjectField projects={projects} value={value} onChange={setValue} />
        <output>{JSON.stringify(toDestination(value))}</output>
      </>
    )
  }

  it('picks an existing project, or names a new one', async () => {
    const user = userEvent.setup()
    render(<Harness projects={[{ id: 'p1', name: 'Cadians' }, { id: 'p2', name: 'Krieg' }]} />)
    const select = screen.getByRole('combobox', { name: 'Project' })
    expect(screen.getByRole('status')).toHaveTextContent('{"projectId":"p1"}')
    await user.selectOptions(select, NEW_PROJECT)
    await user.type(screen.getByRole('textbox', { name: 'New project name' }), 'Orks')
    expect(screen.getByRole('status')).toHaveTextContent('{"newProjectName":"Orks"}')
    await expectAccessible()
  })

  it('with no projects, asks only for a name, starting from "My project"', () => {
    render(<Harness projects={[]} />)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Project' })).toHaveValue('My project')
  })

  it('prefers the given project when it is in the list', () => {
    const projects = [{ id: 'p1' }, { id: 'p2' }]
    expect(initialProjectChoice(projects, 'p2')).toEqual({ projectId: 'p2', newName: '' })
    expect(initialProjectChoice(projects, 'gone')).toEqual({ projectId: 'p1', newName: '' })
    expect(initialProjectChoice([], 'p1')).toEqual({ projectId: NEW_PROJECT, newName: 'My project' })
  })
})

describe('UsernameForm', () => {
  it('sends the username and shows the server’s error on the field', async () => {
    const user = userEvent.setup()
    vi.mocked(setUsernameAction).mockResolvedValue({ ok: false, error: 'That username is taken. Please choose another.' })
    render(<UsernameForm />)
    const field = screen.getByRole('textbox', { name: 'Username' })
    expect(field).toHaveAccessibleDescription(/^3 to 30 characters: lowercase letters/)
    expect(field).not.toHaveAttribute('aria-invalid')
    await user.type(field, 'taken_name')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That username is taken.')
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAttribute('aria-errormessage', 'username-error')
    expect(vi.mocked(setUsernameAction).mock.calls[0]![1].get('username')).toBe('taken_name')
    await expectAccessible()
  })

  it('shows no error after a success, and says it is saving meanwhile', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    vi.mocked(setUsernameAction).mockImplementation(() => new Promise((r) => (finish = () => r(ok))))
    render(<UsernameForm />)
    await user.type(screen.getByRole('textbox', { name: 'Username' }), 'good_name')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('button', { name: 'Saving…' })).toBeDisabled()
    await act(async () => finish())
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('DeleteAccount', () => {
  it('says what goes, and only deletes once the username is typed', async () => {
    const user = userEvent.setup()
    vi.mocked(deleteAccount).mockResolvedValue({ ok: false, error: 'Type your username, painter_one, to confirm.' })
    render(<DeleteAccount username="painter_one" counts={{ projects: 1, palettes: 2, collection: 0 }} />)
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete your account?' })
    expect(dialog).toHaveTextContent('1 project, with 2 palettes and their notes')
    expect(dialog).toHaveTextContent('0 paints in your collection')
    const confirm = screen.getByRole('button', { name: 'Delete my account' })
    expect(confirm).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: 'Type painter_one to confirm' }), ' Painter_One ')
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(vi.mocked(deleteAccount).mock.calls[0]![1].get('confirm')).toBe(' Painter_One ')
    expect(await screen.findByRole('alert')).toHaveTextContent('Type your username')
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('counts in the singular and plural, and shows that it is deleting', async () => {
    const user = userEvent.setup()
    // Resolved at the end: React runs transitions together, so a hanging one would hold up later tests.
    let finish!: () => void
    vi.mocked(deleteAccount).mockImplementation(() => new Promise((r) => (finish = () => r(ok))))
    render(<DeleteAccount username="x_y" counts={{ projects: 2, palettes: 1, collection: 1 }} />)
    await user.click(screen.getByRole('button', { name: 'Delete account' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('2 projects, with 1 palette and their notes')
    expect(screen.getByRole('dialog')).toHaveTextContent('1 paint in your collection')
    await user.type(screen.getByRole('textbox'), 'x_y')
    await user.click(screen.getByRole('button', { name: 'Delete my account' }))
    expect(await screen.findByRole('button', { name: 'Deleting…' })).toBeDisabled()
    await act(async () => finish())
  })
})

describe('CollectionToggle', () => {
  it('sends a visitor to log in, and a new account to choose a username', () => {
    const { rerender } = render(<CollectionToggle collector={{ kind: 'guest' }} paintId="p" />)
    expect(screen.getByRole('link', { name: 'Add to collection' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link')).toHaveAttribute('title', 'Log in to keep track of your paints')
    rerender(<CollectionToggle collector={{ kind: 'incomplete' }} paintId="p" className="custom" />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/welcome')
    expect(screen.getByRole('link')).toHaveClass('custom')
  })

  it('adds and removes the paint, showing the change at once', async () => {
    const user = userEvent.setup()
    render(<CollectionToggle collector={{ kind: 'account', owned: false }} paintId="citadel-red" />)
    await user.click(screen.getByRole('button', { name: 'Add to collection' }))
    expect(addToCollection).toHaveBeenCalledWith('citadel-red')
    const owned = await screen.findByRole('button', { name: 'In my collection' })
    expect(owned).toHaveAttribute('aria-pressed', 'true')
    expect(owned).toHaveAttribute('title', 'Remove from my collection')
    await waitFor(() => expect(owned).toBeEnabled())
    await user.click(owned)
    expect(removeFromCollection).toHaveBeenCalledWith('citadel-red')
    expect(await screen.findByRole('button', { name: 'Add to collection' })).toHaveAttribute('aria-pressed', 'false')
    await expectAccessible()
  })

  it('puts the state back and says why when the save fails', async () => {
    vi.mocked(removeFromCollection).mockResolvedValue({ ok: false, error: 'You need to be logged in with a username to do that.' })
    render(<CollectionToggle collector={{ kind: 'account', owned: true }} paintId="p" className="custom" />)
    const button = screen.getByRole('button', { name: 'In my collection' })
    expect(button).toHaveClass('custom')
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent('You need to be logged in')
    expect(screen.getByRole('button', { name: 'In my collection' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('ProjectDescription', () => {
  it('adds a description, saved with Ctrl+Enter', async () => {
    const user = userEvent.setup()
    render(<ProjectDescription id="p1" initial={null} />)
    await user.click(screen.getByRole('button', { name: 'Add a description' }))
    const field = screen.getByRole('textbox', { name: 'Project description' })
    await user.type(field, '  Kasrkin  ')
    expect(screen.getByText('11 / 2000')).toBeInTheDocument()
    await user.keyboard('{Control>}{Enter}{/Control}')
    expect(setProjectDescription).toHaveBeenCalledWith({ id: 'p1', description: '  Kasrkin  ' })
    expect(await screen.findByText('Kasrkin')).toBeInTheDocument()
    await expectAccessible()
  })

  it('edits, cancels with the button or Escape, and keeps the text on an error', async () => {
    const user = userEvent.setup()
    render(<ProjectDescription id="p1" initial={'Line one\nLine two'} />)
    expect(screen.getByText(/Line one/)).toHaveClass('whitespace-pre-line')
    await user.click(screen.getByRole('button', { name: 'Edit the description' }))
    const field = screen.getByRole('textbox', { name: 'Project description' })
    expect(field).toHaveValue('Line one\nLine two')
    await user.type(field, ' more')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText(/Line two$/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit the description' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('textbox')).toBeNull()

    vi.mocked(setProjectDescription).mockResolvedValue({ ok: false, error: 'Keep the description to 2000 characters or fewer.' })
    await user.click(screen.getByRole('button', { name: 'Edit the description' }))
    await user.keyboard('{Enter}')
    expect(setProjectDescription).not.toHaveBeenCalled()
    await user.keyboard('{Meta>}{Enter}{/Meta}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Keep the description')
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })

  it('removes the description when saved empty, and shows that it is saving', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    vi.mocked(setProjectDescription).mockImplementation(() => new Promise((r) => (finish = () => r(ok))))
    render(<ProjectDescription id="p1" initial="Old" />)
    await user.click(screen.getByRole('button', { name: 'Edit the description' }))
    await user.clear(screen.getByRole('textbox'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await act(async () => finish())
    expect(screen.getByRole('button', { name: 'Add a description' })).toBeInTheDocument()
  })
})
