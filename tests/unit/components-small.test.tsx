// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AdminActionButton } from '@/components/AdminActionButton'
import { AdminNav } from '@/components/AdminNav'
import { BrandSelect } from '@/components/BrandSelect'
import { DifferenceTip } from '@/components/DifferenceTip'
import { HeaderNav } from '@/components/HeaderNav'
import { CheckIcon, CollectionIcon, FlagIcon, IconButton, IconLink, PencilIcon, PlusIcon, SlidersIcon, TrashIcon, WandIcon } from '@/components/IconButton'
import { KindToggles } from '@/components/KindToggles'
import { LegalLinks, LegalLinksInline } from '@/components/LegalLinks'
import { Logo } from '@/components/Logo'
import { Modal } from '@/components/Modal'
import { PaintSymbols } from '@/components/PaintSymbols'
import { SubmissionList } from '@/components/SubmissionList'
import { SwatchStrip } from '@/components/SwatchStrip'
import { WithdrawSubmission } from '@/components/WithdrawSubmission'
import { withdrawSubmission } from '@/server/actions/submissions'
import type { SubmissionRow } from '@/server/queries/submissions'

import { expectAccessible } from '../helpers/a11y'
import { nav } from '../helpers/navigation'

// In the browser a server action is a request to the server, so here it is a stand-in.
vi.mock('@/server/actions/submissions', () => ({ withdrawSubmission: vi.fn(async () => ({ ok: true, data: undefined })) }))

afterEach(() => vi.restoreAllMocks())

describe('SwatchStrip and Logo', () => {
  it('draw a strip of colours and the home link', async () => {
    const { container } = render(
      <>
        <SwatchStrip hexes={['#ff0000', '#00ff00']} />
        <SwatchStrip hexes={[]} className="h-4" />
        <Logo />
      </>,
    )
    const strips = container.querySelectorAll('[aria-hidden="true"].flex')
    expect([...strips[0]!.children].map((c) => (c as HTMLElement).style.backgroundColor)).toEqual(['rgb(255, 0, 0)', 'rgb(0, 255, 0)'])
    expect(strips[1]).toHaveClass('h-4')
    expect(screen.getByRole('link', { name: 'Matchpot' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Matchpot')).toHaveClass('font-kaushan-script')
    await expectAccessible()
  })
})

describe('PaintSymbols', () => {
  it('marks a wash with a drop and a metallic with a sparkle, and plain paints with nothing', () => {
    const { container, rerender } = render(<PaintSymbols type="paint" finish="matt" />)
    expect(container).toBeEmptyDOMElement()
    rerender(<PaintSymbols type="wash" finish="metallic" size="size-3" />)
    expect(screen.getByTitle('Wash')).toHaveTextContent('Wash')
    expect(screen.getByTitle('Metallic')).toHaveTextContent('Metallic')
    expect(container.querySelector('svg')).toHaveClass('size-3')
    rerender(<PaintSymbols type="wash" finish={null} />)
    expect(screen.queryByTitle('Metallic')).toBeNull()
    expect(container.querySelector('svg')).toHaveClass('size-4')
  })
})

describe('DifferenceTip', () => {
  it('explains the number on tap, and hides it on blur or Escape', async () => {
    const user = userEvent.setup()
    render(<DifferenceTip id="tip-1" distance={2.64} />)
    const button = screen.getByRole('button', { name: 'Difference 2.6' })
    const tip = screen.getByRole('tooltip', { hidden: true })
    expect(button).toHaveAttribute('aria-describedby', 'tip-1')
    expect(tip).toHaveClass('invisible')
    await user.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(tip).toHaveClass('visible')
    await user.keyboard('{Escape}')
    expect(tip).toHaveClass('invisible')
    await user.keyboard('a')
    expect(tip).toHaveClass('invisible')
    await user.click(button)
    await user.tab()
    expect(tip).toHaveClass('invisible')
    await expectAccessible()
  })
})

describe('HeaderNav and AdminNav', () => {
  it('mark the current section', () => {
    nav.pathname = '/projects/abc'
    render(<HeaderNav links={[{ href: '/palette', label: 'Palettes' }, { href: '/projects', label: 'Projects' }]} />)
    expect(screen.getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Palettes' })).not.toHaveAttribute('aria-current')
  })

  it('show counts of what is waiting, and the current tab', async () => {
    nav.pathname = '/admin'
    const { rerender } = render(<AdminNav counts={{ submissions: 3, community: 0, colours: 1 }} />)
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: /^Submissions ?3 ?waiting$/ })).toHaveAttribute('href', '/admin/submissions')
    expect(screen.getByRole('link', { name: 'Community' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Colours ?1 ?waiting$/ })).toBeInTheDocument()
    nav.pathname = '/admin/users'
    rerender(<AdminNav counts={{ submissions: 0, community: 0, colours: 0 }} />)
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current')
    await expectAccessible()
  })
})

describe('LegalLinks', () => {
  it('shows Terms and Privacy in the corner, except on paint and colour pages', () => {
    nav.pathname = '/explore'
    const { rerender } = render(<LegalLinks />)
    expect(within(screen.getByRole('navigation', { name: 'Legal' })).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/terms', '/privacy', 'https://buymeacoffee.com/matchpot'])
    nav.pathname = '/paints/citadel-red'
    rerender(<LegalLinks />)
    expect(screen.queryByRole('navigation')).toBeNull()
    nav.pathname = '/colour/9a1115'
    rerender(<LegalLinks />)
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('has an in-page version', () => {
    render(<LegalLinksInline className="mt-8" />)
    expect(screen.getByRole('navigation', { name: 'Legal' })).toHaveClass('mt-8')
    render(<LegalLinksInline />)
    expect(screen.getAllByRole('link', { name: 'Terms' })).toHaveLength(2)
  })
})

describe('BrandSelect', () => {
  const brands = [
    { id: 'vallejo', name: 'Vallejo', count: 4 },
    { id: 'tamiya', name: 'Tamiya', count: 2 },
  ]

  it('goes to the matches for the chosen brand, keeping the other filters', async () => {
    const user = userEvent.setup()
    render(<BrandSelect brands={brands} active={null} basePath="/paints/x" own kind="no-wash" total={6} />)
    const select = screen.getByRole('combobox', { name: 'Filter by brand' })
    expect([...select.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['All brands (6)', 'Vallejo (4)', 'Tamiya (2)'])
    await user.selectOptions(select, 'tamiya')
    expect(nav.router.push).toHaveBeenLastCalledWith('/paints/x?brand=tamiya&kind=no-wash&own=1', { scroll: false })
    await user.selectOptions(select, '')
    expect(nav.router.push).toHaveBeenLastCalledWith('/paints/x?kind=no-wash&own=1', { scroll: false })
    // Without JavaScript the form submits these.
    const form = select.closest('form')!
    expect(form).toHaveAttribute('action', '/paints/x')
    expect([...form.querySelectorAll('input[type=hidden]')].map((i) => `${i.getAttribute('name')}=${i.getAttribute('value')}`)).toEqual(['own=1', 'kind=no-wash'])
    await expectAccessible()
  })

  it('starts on the active brand, leaves out hidden filters that are off, and hides with fewer than two brands', () => {
    const { rerender, container } = render(<BrandSelect brands={brands} active="vallejo" basePath="/colour/aaa" own={false} total={6} />)
    expect(screen.getByRole('combobox')).toHaveValue('vallejo')
    expect(container.querySelectorAll('input[type=hidden]')).toHaveLength(0)
    rerender(<BrandSelect brands={brands.slice(0, 1)} active={null} basePath="/colour/aaa" own={false} total={4} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('KindToggles', () => {
  it('cycles each kind through all, only and none, as links', async () => {
    const { rerender } = render(<KindToggles kinds={['metallic', 'no-metallic', 'wash', 'no-wash']} active={null} basePath="/paints/x" brand="vallejo" own />)
    const metal = screen.getByRole('link', { name: 'Metallics' })
    expect(metal).toHaveAttribute('href', '/paints/x?brand=vallejo&kind=metallic&own=1')
    expect(metal).toHaveAttribute('title', 'Show only metallics')
    expect(metal).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Washes' })).toHaveAttribute('href', '/paints/x?brand=vallejo&kind=wash&own=1')

    rerender(<KindToggles kinds={['metallic', 'no-metallic']} active="metallic" basePath="/paints/x" brand={null} own={false} />)
    const only = screen.getByRole('link', { name: 'Only metallics' })
    expect(only).toHaveAttribute('href', '/paints/x?kind=no-metallic')
    expect(only).toHaveAttribute('aria-current', 'true')
    expect(only).toHaveAttribute('title', 'Hide metallics')
    expect(screen.queryByRole('link', { name: /wash/i })).toBeNull()

    rerender(<KindToggles kinds={['metallic', 'no-metallic']} active="no-metallic" basePath="/paints/x" brand={null} own={false} />)
    const none = screen.getByRole('link', { name: 'No metallics' })
    expect(none).toHaveAttribute('href', '/paints/x')
    expect(none).toHaveAttribute('title', 'Show metallics again')
    await expectAccessible()
  })

  it('renders nothing when no kind is on offer', () => {
    const { container } = render(<KindToggles kinds={[]} active={null} basePath="/x" brand={null} own={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})

describe('Modal', () => {
  it('opens as a dialog with its title, and closes by the button, Escape or the backdrop', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const { rerender } = render(
      <Modal open={false} onClose={onClose} title="Add a paint">
        <p>Body</p>
      </Modal>,
    )
    expect(screen.queryByText('Body')).toBeNull()
    rerender(
      <Modal open onClose={onClose} title="Add a paint">
        <p>Body</p>
      </Modal>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Add a paint' })
    expect(dialog).toHaveAttribute('open')
    expect(within(dialog).getByText('Body')).toBeInTheDocument()
    await expectAccessible()

    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.click(screen.getByText('Body'))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(dialog)
    expect(onClose).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(3) // the dialog's own close event
    expect(dialog).not.toHaveAttribute('open')

    // Reopened, then closed by the parent.
    rerender(<Modal open={false} onClose={onClose} title="Add a paint">{null}</Modal>)
    rerender(<Modal open onClose={onClose} title="Add a paint">{null}</Modal>)
    expect(dialog).toHaveAttribute('open')
    rerender(<Modal open={false} onClose={onClose} title="Add a paint">{null}</Modal>)
    expect(dialog).not.toHaveAttribute('open')
  })

  it('is open before its fields mount, so autoFocus works', () => {
    render(
      <Modal open onClose={() => {}} title="Name">
        <input aria-label="Name" autoFocus />
      </Modal>,
    )
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
  })

  it('leaves a dialog that is already open as it is', () => {
    const { container, rerender } = render(<Modal open={false} onClose={() => {}} title="T">{null}</Modal>)
    const dialog = container.querySelector('dialog')!
    const showModal = vi.spyOn(dialog, 'showModal')
    dialog.setAttribute('open', '')
    rerender(<Modal open onClose={() => {}} title="T">{null}</Modal>)
    expect(showModal).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'T' })).toBeInTheDocument()
  })
})

describe('AdminActionButton', () => {
  it('runs the action after a confirm, shows its error, and does nothing when cancelled', async () => {
    const user = userEvent.setup()
    const action = vi.fn<(args: { id: string; confirm?: string }) => Promise<{ ok: false; error: string }>>(async () => ({ ok: false, error: 'Only admins can do that.' }))
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<AdminActionButton action={action} args={{ id: 'p1' }} label="Hide" confirm="Hide it?" danger />)
    const button = screen.getByRole('button', { name: 'Hide' })
    expect(button).toHaveClass('text-red-700')
    await user.click(button)
    expect(action).not.toHaveBeenCalled()
    await user.click(button)
    expect(action).toHaveBeenCalledWith({ id: 'p1' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Only admins can do that.')
  })

  it('asks for a typed value with a prompt, and runs without a question when there is none', async () => {
    const user = userEvent.setup()
    const action = vi.fn<(args: { id: string; confirm?: string }) => Promise<{ ok: true }>>(async () => ({ ok: true }))
    vi.spyOn(window, 'prompt').mockReturnValueOnce(null).mockReturnValueOnce('doomed_user')
    const { rerender } = render(<AdminActionButton action={action} args={{ id: 'u1' }} label="Delete" prompt="Type the username" />)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(action).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(action).toHaveBeenLastCalledWith({ id: 'u1', confirm: 'doomed_user' })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled())
    expect(screen.queryByRole('alert')).toBeNull()

    rerender(<AdminActionButton action={action} args={{ id: 'r1' }} label="Dismiss" />)
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(action).toHaveBeenLastCalledWith({ id: 'r1' })
  })

  it('shows that it is working while the action runs', async () => {
    let finish!: () => void
    const action = vi.fn(() => new Promise<{ ok: true }>((r) => (finish = () => r({ ok: true }))))
    render(<AdminActionButton action={action} args={{}} label="Resolve" />)
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    expect(await screen.findByRole('button', { name: '…' })).toBeDisabled()
    await act(async () => finish())
    expect(screen.getByRole('button', { name: 'Resolve' })).toBeEnabled()
  })
})

describe('WithdrawSubmission', () => {
  it('withdraws after a confirm, and not without', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<WithdrawSubmission id="s1" name="Kantor Blue" />)
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(withdrawSubmission).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(confirm).toHaveBeenLastCalledWith('Withdraw Kantor Blue?')
    expect(withdrawSubmission).toHaveBeenCalledWith({ id: 's1' })
  })

  /**
   * The error used to be thrown away, so a submission reviewed between the page loading and the
   * button being pressed just did nothing.
   */
  it('shows why a withdrawal was refused, and clears it on the next try', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.mocked(withdrawSubmission).mockResolvedValueOnce({ ok: false, error: 'That submission has already been reviewed.' })
    render(<WithdrawSubmission id="s1" name="Kantor Blue" />)

    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That submission has already been reviewed.')

    vi.mocked(withdrawSubmission).mockResolvedValueOnce({ ok: true, data: undefined })
    await user.click(screen.getByRole('button', { name: 'Withdraw' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })
})

describe('SubmissionList', () => {
  const row = (over: Partial<SubmissionRow>): SubmissionRow => ({
    id: 's1',
    brandId: 'citadel',
    newBrand: null,
    brandName: 'Citadel',
    name: 'Kantor Blue',
    code: null,
    range: 'Base',
    hex: '#02134E',
    type: 'paint',
    finish: 'matt',
    note: null,
    status: 'PENDING',
    reviewNote: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    paintId: null,
    ...over,
  })

  it('shows each submission with its status, details, notes, link and actions', async () => {
    render(
      <SubmissionList
        rows={[
          row({ code: 'K1', note: 'From the site', submitter: 'painter_one' }),
          row({ id: 's2', name: 'Approved one', status: 'APPROVED', paintId: 'citadel-kantor-blue', type: null, finish: null, range: null }),
          row({ id: 's3', name: 'Rejected one', status: 'REJECTED', reviewNote: 'Already listed' }),
        ]}
        actions={(r) => <button type="button">Act on {r.name}</button>}
      />,
    )
    const items = screen.getAllByRole('listitem')
    expect(within(items[0]!).getByText('Waiting for review')).toBeInTheDocument()
    expect(items[0]).toHaveTextContent('Citadel · K1 · Base · Paint · Matt · #02134E')
    expect(items[0]).toHaveTextContent('From painter_one · 1 Dec 2026')
    expect(items[0]).toHaveTextContent('“From the site”')
    expect(within(items[1]!).getByText('Approved')).toBeInTheDocument()
    expect(items[1]).toHaveTextContent('Citadel · #02134E')
    expect(within(items[1]!).getByRole('link', { name: 'See it in the catalogue' })).toHaveAttribute('href', '/paints/citadel-kantor-blue')
    expect(items[2]).toHaveTextContent('Not added')
    expect(items[2]).toHaveTextContent('Reviewer: Already listed')
    expect(within(items[2]!).getByRole('button', { name: 'Act on Rejected one' })).toBeInTheDocument()
    await expectAccessible()
  })

  it('works without actions', () => {
    render(<SubmissionList rows={[row({})]} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('IconButton and IconLink', () => {
  it('label round icon buttons and links, in each tone and size', async () => {
    const onClick = vi.fn()
    render(
      <>
        <IconButton label="Rename" icon={<PencilIcon />} onClick={onClick} />
        <IconButton label="Delete" icon={<TrashIcon />} tone="danger" size="sm" className="extra" disabled />
        <IconButton label="Edit colours" icon={<SlidersIcon />} tone="on" />
        <IconButton label="Save" icon={<CheckIcon />} tone="primary" />
        <IconLink label="Open in generator" icon={<WandIcon />} href="/palette?p=a,b" />
        <IconLink label="Add" icon={<PlusIcon />} href="/x" tone="primary" size="sm" className="extra" />
        <IconLink label="My collection" icon={<CollectionIcon />} href="/collection" />
        <IconButton label="Report" icon={<FlagIcon />} />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    expect(onClick).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Rename' })).toHaveAttribute('title', 'Rename')
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('size-8', 'extra')
    expect(screen.getByRole('button', { name: 'Edit colours' })).toHaveClass('bg-neutral-900')
    expect(screen.getByRole('link', { name: 'Open in generator' })).toHaveAttribute('href', '/palette?p=a,b')
    expect(screen.getByRole('link', { name: 'Add' })).toHaveClass('size-8', 'extra')
    expect(document.querySelectorAll('svg')).toHaveLength(8)
    await expectAccessible()
  })
})
