// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ColourNoteDialog } from '@/components/ColourNoteDialog'
import { CopyProjectButton, ReportButton } from '@/components/CommunityActions'
import { ReportColour } from '@/components/ReportColour'
import { ReviewSubmission } from '@/components/ReviewSubmission'
import { ShareControls } from '@/components/ShareControls'
import { SubmitPaintForm } from '@/components/SubmitPaintForm'
import { approveSubmission, rejectSubmission } from '@/server/actions/admin'
import { copyProject, reportProject, setProjectVisibility } from '@/server/actions/community'
import { reportPaint } from '@/server/actions/paint-report'
import { submitPaint } from '@/server/actions/submissions'
import type { SubmissionRow } from '@/server/queries/submissions'

import { expectAccessible } from '../helpers/a11y'
import { nav } from '../helpers/navigation'

// Server actions are requests to the server from the browser, so here they are stand-ins.
vi.mock('@/server/actions/paint-report', () => ({ reportPaint: vi.fn() }))
vi.mock('@/server/actions/community', () => ({ copyProject: vi.fn(), reportProject: vi.fn(), setProjectVisibility: vi.fn() }))
vi.mock('@/server/actions/admin', () => ({ approveSubmission: vi.fn(), rejectSubmission: vi.fn() }))
vi.mock('@/server/actions/submissions', () => ({ submitPaint: vi.fn() }))

const ok = { ok: true as const, data: undefined }
/** A promise resolved by the test, for checking what shows while an action runs. */
function later<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  for (const fn of [reportPaint, copyProject, reportProject, setProjectVisibility, approveSubmission, rejectSubmission, submitPaint]) vi.mocked(fn).mockReset()
})
afterEach(() => vi.restoreAllMocks())

describe('ReportColour', () => {
  it('sends a visitor to log in and a new account to choose a username', () => {
    const { rerender } = render(<ReportColour paintId="p" paintName="Red" hex="#9A1115" viewer="guest" />)
    expect(screen.getByRole('link', { name: 'Log in to report a problem with this colour' })).toHaveAttribute('href', '/login')
    rerender(<ReportColour paintId="p" paintName="Red" hex="#9A1115" viewer="incomplete" />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/welcome')
  })

  it('reports what looks wrong, with a suggested colour and a note, and thanks', async () => {
    const user = userEvent.setup()
    vi.mocked(reportPaint).mockResolvedValue(ok)
    render(<ReportColour paintId="citadel-red" paintName="Mephiston Red" hex="#9A1115" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Report a problem with this colour' }))
    const dialog = screen.getByRole('dialog', { name: 'Report the colour of Mephiston Red' })
    const send = within(dialog).getByRole('button', { name: 'Send report' })
    expect(send).toBeDisabled()
    await user.click(within(dialog).getByRole('radio', { name: 'Too dark' }))
    expect(send).toBeEnabled()
    const hexField = within(dialog).getByRole('textbox', { name: /What should it look like/ })
    expect(hexField).toHaveAttribute('placeholder', '#9A1115')
    expect(within(dialog).getByLabelText('Pick the colour it should be')).toHaveValue('#9a1115')
    await user.type(hexField, 'b01c20')
    expect(within(dialog).getByLabelText('Pick the colour it should be')).toHaveValue('#b01c20')
    fireEvent.change(within(dialog).getByLabelText('Pick the colour it should be'), { target: { value: '#c02030' } })
    expect(hexField).toHaveValue('#C02030')
    await user.type(within(dialog).getByRole('textbox', { name: /Anything else/ }), 'In daylight')
    await expectAccessible()
    await user.click(send)
    expect(reportPaint).toHaveBeenCalledWith({ paintId: 'citadel-red', issue: 'too-dark', suggestedHex: '#C02030', note: 'In daylight' })
    expect(await within(dialog).findByText('Thanks. A moderator will check the colour.')).toBeInTheDocument()
    // The dialog's own × is first; the form's Close button is the last.
    await user.click(within(dialog).getAllByRole('button', { name: 'Close' }).at(-1)!)
    expect(screen.queryByText(/Thanks/)).toBeNull()
  })

  it('needs a note for "something else", shows the error, and cancels', async () => {
    const user = userEvent.setup()
    const pending = later<{ ok: false; error: string }>()
    vi.mocked(reportPaint).mockReturnValue(pending.promise)
    render(<ReportColour paintId="p" paintName="Red" hex="#9A1115" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Report a problem with this colour' }))
    await user.click(screen.getByRole('radio', { name: 'Something else' }))
    expect(screen.getByText('(needed)')).toBeInTheDocument()
    const send = screen.getByRole('button', { name: 'Send report' })
    expect(send).toBeDisabled()
    await user.type(screen.getByRole('textbox', { name: /Anything else/ }), 'Odd')
    await user.click(send)
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
    await act(async () => pending.resolve({ ok: false, error: 'You have already reported this colour.' }))
    expect(screen.getByRole('alert')).toHaveTextContent('You have already reported this colour.')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('does not send a form submitted without an issue', async () => {
    const user = userEvent.setup()
    render(<ReportColour paintId="p" paintName="Red" hex="#9A1115" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Report a problem with this colour' }))
    fireEvent.submit(screen.getByRole('button', { name: 'Send report' }).closest('form')!)
    expect(reportPaint).not.toHaveBeenCalled()
  })
})

describe('ColourNoteDialog', () => {
  const colour = { name: 'Mephiston Red', detail: 'Citadel · Base', hex: '#9A1115' }

  it('opens on the text box when there is no note, and saves it', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn(async () => null)
    const onClose = vi.fn()
    render(<ColourNoteDialog open onClose={onClose} colour={colour} note="" onSave={onSave} />)
    expect(screen.getByRole('dialog', { name: 'Note on Mephiston Red' })).toHaveTextContent('Citadel · Base')
    const box = screen.getByRole('textbox', { name: 'Note' })
    expect(box).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user.type(box, 'Base coat')
    expect(box).toHaveAccessibleDescription('9 / 250')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledWith('Base coat')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    await expectAccessible()
  })

  it('shows a note with Edit and Delete; Cancel goes back to it, and a failed save says why', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn(async () => 'That colour is no longer in this palette.')
    const onClose = vi.fn()
    render(<ColourNoteDialog open onClose={onClose} colour={colour} note="Two thin coats" onSave={onSave} />)
    expect(screen.getByText('Two thin coats')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit note' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Edit note' }))
    await user.type(screen.getByRole('textbox'), ' more')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Two thin coats')).toBeInTheDocument()

    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    await user.click(screen.getByRole('button', { name: 'Delete note' }))
    expect(onSave).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Delete note' }))
    expect(onSave).toHaveBeenCalledWith('')
    expect(await screen.findByRole('alert')).toHaveTextContent('That colour is no longer in this palette.')
    expect(onClose).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Edit note' }))
    await user.type(screen.getByRole('textbox'), '!')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('cancelling a new note closes the dialog, and shows that it is saving', async () => {
    const user = userEvent.setup()
    const saving = later<string | null>()
    const onClose = vi.fn()
    const { rerender } = render(<ColourNoteDialog open onClose={onClose} colour={colour} note="" onSave={() => saving.promise} />)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.type(screen.getByRole('textbox'), 'x')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    await act(async () => saving.resolve(null))
    rerender(<ColourNoteDialog open={false} onClose={onClose} colour={colour} note="" onSave={async () => null} />)
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('ShareControls', () => {
  // After userEvent.setup(), which puts its own clipboard on navigator.
  const stubClipboard = () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => {})
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    return writeText
  }

  it('makes a project public, gets its link, and copies it', async () => {
    const user = userEvent.setup()
    const writeText = stubClipboard()
    vi.mocked(setProjectVisibility).mockResolvedValue({ ok: true, data: { slug: 'cadians-abcde' } })
    render(<ShareControls id="p1" initial={{ isPublic: false, showNotes: true, slug: null, hidden: false }} />)
    const toggle = screen.getByRole('switch', { name: 'Private: only you can see it' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.click(toggle)
    expect(setProjectVisibility).toHaveBeenCalledWith({ id: 'p1', isPublic: true, showNotes: true })
    expect(screen.getByRole('switch', { name: /^Public/ })).toHaveAttribute('aria-checked', 'true')
    expect(await screen.findByRole('link', { name: 'View public page' })).toHaveAttribute('href', '/p/cadians-abcde')
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(writeText).toHaveBeenCalledWith('http://localhost:3000/p/cadians-abcde')
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeInTheDocument()
    await act(async () => vi.advanceTimersByTime(2000))
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    vi.useRealTimers()
    await expectAccessible()
  })

  it('hides notes, offers the link in a prompt when copying is blocked, and undoes a failed change', async () => {
    const user = userEvent.setup()
    vi.mocked(setProjectVisibility).mockResolvedValueOnce({ ok: true, data: { slug: 'krieg-abcde' } }).mockResolvedValueOnce({ ok: false, error: 'A moderator hid this project.' })
    stubClipboard().mockRejectedValue(new Error('denied'))
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null)
    render(<ShareControls id="p1" initial={{ isPublic: true, showNotes: true, slug: 'krieg-abcde', hidden: false }} />)
    await user.click(screen.getByRole('checkbox', { name: 'Show notes' }))
    expect(setProjectVisibility).toHaveBeenLastCalledWith({ id: 'p1', isPublic: true, showNotes: false })
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeEnabled())
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(prompt).toHaveBeenCalledWith('Copy this link', 'http://localhost:3000/p/krieg-abcde')
    await user.click(screen.getByRole('switch'))
    expect(await screen.findByRole('alert')).toHaveTextContent('A moderator hid this project.')
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  })

  it('says when a moderator hid the project, and shows no link before there is one', () => {
    const { rerender } = render(<ShareControls id="p1" initial={{ isPublic: false, showNotes: true, slug: null, hidden: true }} />)
    expect(screen.getByText('A moderator hid this project from the community, so it is private.')).toBeInTheDocument()
    expect(screen.queryByRole('switch')).toBeNull()
    rerender(<ShareControls id="p2" initial={{ isPublic: true, showNotes: true, slug: null, hidden: false }} />)
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull()
  })
})

describe('CommunityActions', () => {
  it('Save a copy sends visitors to log in, and copies for an account, then opens the copy', async () => {
    const user = userEvent.setup()
    const copying = later<{ ok: true; data: { id: string } }>()
    vi.mocked(copyProject).mockReturnValue(copying.promise)
    const { rerender } = render(<CopyProjectButton slug="krieg-abcde" viewer="guest" />)
    expect(screen.getByRole('link', { name: 'Save a copy' })).toHaveAttribute('href', '/login')
    rerender(<CopyProjectButton slug="krieg-abcde" viewer="incomplete" />)
    expect(screen.getByRole('link', { name: 'Save a copy' })).toHaveAttribute('href', '/welcome')
    rerender(<CopyProjectButton slug="krieg-abcde" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Save a copy' }))
    expect(copyProject).toHaveBeenCalledWith({ slug: 'krieg-abcde' })
    expect(screen.getByRole('button', { name: 'Copying…' })).toBeDisabled()
    await act(async () => copying.resolve({ ok: true, data: { id: 'copy-1' } }))
    expect(nav.router.push).toHaveBeenCalledWith('/projects/copy-1')
  })

  it('Save a copy shows why it failed', async () => {
    const user = userEvent.setup()
    vi.mocked(copyProject).mockResolvedValue({ ok: false, error: 'This is already one of your projects.' })
    render(<CopyProjectButton slug="mine" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Save a copy' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This is already one of your projects.')
    expect(nav.router.push).not.toHaveBeenCalled()
  })

  it('Report sends visitors to log in, and sends a reason for an account', async () => {
    const user = userEvent.setup()
    const sending = later<typeof ok>()
    vi.mocked(reportProject).mockReturnValue(sending.promise)
    const { rerender } = render(<ReportButton slug="krieg-abcde" viewer="guest" />)
    expect(screen.getByRole('link', { name: 'Log in to report this project' })).toHaveAttribute('href', '/login')
    rerender(<ReportButton slug="krieg-abcde" viewer="incomplete" />)
    expect(screen.getByRole('link', { name: 'Log in to report this project' })).toHaveAttribute('href', '/welcome')
    rerender(<ReportButton slug="krieg-abcde" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Report this project' }))
    const box = screen.getByRole('textbox', { name: 'What is wrong?' })
    expect(box).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Send report' })).toBeDisabled()
    await user.type(box, 'Rude name')
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Send report' }))
    expect(reportProject).toHaveBeenCalledWith({ slug: 'krieg-abcde', reason: 'Rude name' })
    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled()
    await act(async () => sending.resolve(ok))
    expect(screen.getByText('Thanks. A moderator will look at it.')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!)
    expect(screen.queryByText(/Thanks/)).toBeNull()
  })

  it('Report shows why it failed, and cancels', async () => {
    const user = userEvent.setup()
    vi.mocked(reportProject).mockResolvedValue({ ok: false, error: 'You cannot report your own project.' })
    render(<ReportButton slug="mine" viewer="account" />)
    await user.click(screen.getByRole('button', { name: 'Report this project' }))
    await user.type(screen.getByRole('textbox'), 'Testing')
    await user.click(screen.getByRole('button', { name: 'Send report' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot report your own project.')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('ReviewSubmission', () => {
  const row = (over: Partial<SubmissionRow> = {}): SubmissionRow => ({
    id: 's1', brandId: 'citadel', newBrand: null, brandName: 'Citadel', name: 'Kantor Blue', code: null, range: 'Base', hex: '#02134E',
    type: null, finish: null, note: 'From the website', status: 'PENDING', reviewNote: null, createdAt: new Date(), paintId: null, submitter: 'painter_one', ...over,
  })
  const brands = [{ id: 'citadel', name: 'Citadel' }, { id: 'vallejo', name: 'Vallejo' }]

  it('approves with the admin’s corrections, showing the nearest paints of the brand', async () => {
    const user = userEvent.setup()
    const adding = later<{ ok: true; data: { paintId: string } }>()
    vi.mocked(approveSubmission).mockReturnValue(adding.promise)
    render(<ReviewSubmission row={row()} brands={brands} nearest={[{ id: 'citadel-blue', name: 'Altdorf Blue', hex: '#1F3F8C', distance: 3.14 }]} />)
    await user.click(screen.getByRole('button', { name: 'Review' }))
    const dialog = screen.getByRole('dialog', { name: 'Review Kantor Blue' })
    expect(dialog).toHaveTextContent('From painter_one: “From the website”')
    expect(within(dialog).getByRole('link', { name: 'Altdorf Blue' })).toHaveAttribute('href', '/paints/citadel-blue')
    expect(dialog).toHaveTextContent('3.1')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Brand' }), 'vallejo')
    await user.type(within(dialog).getByRole('textbox', { name: 'Code' }), '70.900')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Type' }), 'paint')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Finish' }), 'matt')
    await expectAccessible()
    await user.click(within(dialog).getByRole('button', { name: 'Approve and add' }))
    expect(approveSubmission).toHaveBeenCalledWith({
      id: 's1',
      values: { brandId: 'vallejo', newBrand: '', name: 'Kantor Blue', code: '70.900', range: 'Base', hex: '#02134E', type: 'paint', finish: 'matt', note: 'From the website' },
    })
    expect(within(dialog).getByRole('button', { name: 'Adding…' })).toBeDisabled()
    await act(async () => adding.resolve({ ok: true, data: { paintId: 'vallejo-70-900' } }))
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('approves a new brand by name, and cannot approve without a valid colour', async () => {
    const user = userEvent.setup()
    vi.mocked(approveSubmission).mockResolvedValue({ ok: false, error: 'That brand is not in the catalogue.' })
    render(<ReviewSubmission row={row({ brandId: null, newBrand: 'Kimera', note: null, code: 'K1', range: null, type: 'wash', finish: 'gloss' })} brands={brands} nearest={[]} />)
    await user.click(screen.getByRole('button', { name: 'Review' }))
    expect(screen.getByRole('combobox', { name: 'Brand' })).toHaveValue('new')
    expect(screen.getByRole('textbox', { name: 'New brand name' })).toHaveValue('Kimera')
    expect(screen.getByRole('dialog')).toHaveTextContent('From painter_one')
    expect(screen.queryByText('Nearest paints already in this brand')).toBeNull()
    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveValue('wash')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), '')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Finish' }), '')
    await user.click(screen.getByRole('button', { name: 'Approve and add' }))
    expect(approveSubmission).toHaveBeenCalledWith({ id: 's1', values: expect.objectContaining({ brandId: '', newBrand: 'Kimera', code: 'K1', range: '', type: null, finish: null, note: '' }) })
    expect(await screen.findByRole('alert')).toHaveTextContent('That brand is not in the catalogue.')
    await user.clear(screen.getByRole('textbox', { name: 'Colour' }))
    await user.type(screen.getByRole('textbox', { name: 'Colour' }), 'blue')
    expect(screen.getByRole('button', { name: 'Approve and add' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('rejects with a reason, and can go back', async () => {
    const user = userEvent.setup()
    const rejecting = later<{ ok: false; error: string }>()
    vi.mocked(rejectSubmission).mockReturnValueOnce(rejecting.promise).mockResolvedValueOnce(ok)
    render(<ReviewSubmission row={row()} brands={brands} nearest={[]} />)
    await user.click(screen.getByRole('button', { name: 'Review' }))
    await user.click(screen.getByRole('button', { name: 'Reject…' }))
    const reason = screen.getByRole('textbox', { name: /Why not/ })
    expect(reason).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.queryByRole('textbox', { name: /Why not/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Reject…' }))
    await user.type(screen.getByRole('textbox', { name: /Why not/ }), 'Already listed')
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    expect(rejectSubmission).toHaveBeenLastCalledWith({ id: 's1', reviewNote: 'Already listed' })
    expect(screen.getByRole('button', { name: 'Rejecting…' })).toBeDisabled()
    await act(async () => rejecting.resolve({ ok: false, error: 'That submission has already been reviewed.' }))
    expect(screen.getByRole('alert')).toHaveTextContent('already been reviewed')
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('SubmitPaintForm', () => {
  const brands = [{ id: 'citadel', name: 'Citadel' }, { id: 'vallejo', name: 'Vallejo' }]
  const ranges = { citadel: ['Base', 'Layer'] }

  it('submits a paint, suggesting the brand’s ranges, and offers another', async () => {
    const user = userEvent.setup()
    const sending = later<{ ok: true; data: { id: string } }>()
    vi.mocked(submitPaint).mockReturnValue(sending.promise)
    const { container } = render(<SubmitPaintForm brands={brands} ranges={ranges} />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Brand' }), 'citadel')
    expect([...container.querySelectorAll('datalist option')].map((o) => o.getAttribute('value'))).toEqual(['Base', 'Layer'])
    await user.type(screen.getByRole('textbox', { name: 'Paint name' }), 'Kantor Blue')
    await user.type(screen.getByRole('textbox', { name: /Code/ }), 'K1')
    await user.type(screen.getByRole('combobox', { name: /Range/ }), 'Base')
    const hex = screen.getByRole('textbox', { name: 'Colour' })
    await user.type(hex, '02134e')
    expect(screen.getByLabelText('Pick the colour')).toHaveValue('#02134e')
    fireEvent.change(screen.getByLabelText('Pick the colour'), { target: { value: '#02134f' } })
    expect(hex).toHaveValue('#02134F')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type' }), 'paint')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Finish' }), 'matt')
    await user.type(screen.getByRole('textbox', { name: /Where is the colour from/ }), 'The website')
    await expectAccessible()
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(submitPaint).toHaveBeenCalledWith({ brandId: 'citadel', newBrand: '', name: 'Kantor Blue', code: 'K1', range: 'Base', hex: '#02134F', type: 'paint', finish: 'matt', note: 'The website' })
    expect(screen.getByRole('button', { name: 'Submitting…' })).toBeDisabled()
    await act(async () => sending.resolve({ ok: true, data: { id: 's1' } }))
    expect(screen.getByText('Thanks, your paint is waiting for review.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'My submissions' })).toHaveAttribute('href', '/submissions')
    await user.click(screen.getByRole('button', { name: 'Submit another' }))
    expect(screen.getByRole('combobox', { name: 'Brand' })).toHaveValue('citadel')
    expect(screen.getByRole('textbox', { name: 'Paint name' })).toHaveValue('')
  })

  it('takes a new brand under Other, and shows an error with a link to a paint already listed', async () => {
    const user = userEvent.setup()
    vi.mocked(submitPaint)
      .mockResolvedValueOnce({ ok: false, error: 'Citadel Mephiston Red is already in the catalogue.', existing: { id: 'citadel-mephiston-red', name: 'Mephiston Red' } })
      .mockResolvedValueOnce({ ok: false, error: 'Give the paint its name.' })
    render(<SubmitPaintForm brands={brands} ranges={ranges} />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Brand' }), 'other')
    const newBrand = screen.getByRole('textbox', { name: 'Brand name' })
    expect(newBrand).toHaveFocus()
    await user.type(newBrand, 'Kimera')
    await user.type(screen.getByRole('textbox', { name: 'Paint name' }), 'Mephiston Red')
    await user.type(screen.getByRole('textbox', { name: 'Colour' }), '9a1115')
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(submitPaint).toHaveBeenLastCalledWith(expect.objectContaining({ brandId: '', newBrand: 'Kimera', type: null, finish: null }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Citadel Mephiston Red is already in the catalogue.')
    expect(screen.getByRole('link', { name: 'See Mephiston Red' })).toHaveAttribute('href', '/paints/citadel-mephiston-red')
    await user.click(screen.getByRole('button', { name: 'Submit for review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Give the paint its name.')
    expect(screen.queryByRole('link', { name: /See / })).toBeNull()
  })
})
