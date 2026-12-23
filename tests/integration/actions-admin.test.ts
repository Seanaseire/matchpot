import { revalidatePath } from 'next/cache'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/lib/db'
import {
  approveSubmission,
  deleteProjectAsAdmin,
  deleteUserAsAdmin,
  dismissReport,
  hideProject,
  rejectSubmission,
  disableUser,
  enableUser,
  resolvePaintReport,
  unhideProject,
} from '@/server/actions/admin'
import { getCatalogue } from '@/server/queries/paints'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue, signedIn, signInAs } from './fixtures'
import { revalidated } from './request'

const NO = { ok: false, error: 'Only admins can do that.' }
const INVALID = { ok: false, error: 'That is not valid.' }
const OK = { ok: true, data: undefined }
const REFRESH = [['/admin', 'layout'], ['/explore']]

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

const submissionValues = {
  brandId: 'citadel',
  name: 'Kantor Blue',
  code: '',
  range: 'Base',
  hex: '#02134E',
  type: null,
  finish: null,
  note: '',
}

async function pendingSubmission(userId: string, over: Omit<Partial<typeof submissionValues>, 'brandId' | 'range'> & { newBrand?: string | null; brandId?: string | null; range?: string | null } = {}) {
  return db.paintSubmission.create({ data: { userId, brandId: 'citadel', name: 'Kantor Blue', range: 'Base', hex: '#02134E', ...over } })
}

async function publicProject(userId: string, name = 'Cadians') {
  return db.project.create({ data: { userId, name, isPublic: true, slug: `${name.toLowerCase()}-abcde`, publishedAt: new Date() } })
}

describe('every admin action', () => {
  const calls: Array<[string, () => Promise<unknown>]> = [
    ['disableUser', () => disableUser({ userId: 'x', confirm: 'x' })],
    ['enableUser', () => enableUser({ userId: 'x' })],
    ['deleteUserAsAdmin', () => deleteUserAsAdmin({ userId: 'x', confirm: 'x' })],
    ['hideProject', () => hideProject({ projectId: 'x' })],
    ['unhideProject', () => unhideProject({ projectId: 'x' })],
    ['deleteProjectAsAdmin', () => deleteProjectAsAdmin({ projectId: 'x' })],
    ['dismissReport', () => dismissReport({ reportId: 'x' })],
    ['resolvePaintReport', () => resolvePaintReport({ reportId: 'x' })],
    ['approveSubmission', () => approveSubmission({ id: 'x', values: submissionValues })],
    ['rejectSubmission', () => rejectSubmission({ id: 'x', reviewNote: '' })],
  ]

  it.each(calls)('%s refuses a visitor, a new account and a normal user', async (_name, call) => {
    await signInAs(null)
    expect(await call()).toEqual(NO)
    await signedIn({ username: null })
    expect(await call()).toEqual(NO)
    await signedIn()
    expect(await call()).toEqual(NO)
    expect(revalidated()).toEqual([])
  })

  it.each(calls)('%s refuses a missing input and a bad id', async (name) => {
    await signedIn({ role: 'ADMIN' })
    const bad: Record<string, unknown> = {
      disableUser: { userId: '' },
      enableUser: { userId: 'x'.repeat(41) },
      deleteUserAsAdmin: { userId: '' },
      hideProject: { projectId: '' },
      unhideProject: { projectId: 'x'.repeat(41) },
      deleteProjectAsAdmin: { projectId: 7 },
      dismissReport: { reportId: '' },
      resolvePaintReport: { reportId: 42 },
      approveSubmission: { id: 'x'.repeat(41), values: submissionValues },
      rejectSubmission: { id: '' },
    }
    expect(await callWith(name, bad[name])).toEqual(INVALID)
    expect(await callWith(name, undefined)).toEqual(INVALID)
  })
})

/** Calls an admin action with a raw input, as a direct request could. */
function callWith(name: string, input: unknown): Promise<unknown> {
  const actions: Record<string, (i: never) => Promise<unknown>> = {
    disableUser,
    enableUser,
    deleteUserAsAdmin,
    hideProject,
    unhideProject,
    deleteProjectAsAdmin,
    dismissReport,
    resolvePaintReport,
    approveSubmission,
    rejectSubmission,
  }
  return actions[name]!(input as never)
}

describe('disableUser and enableUser', () => {
  it('disables the account after the username is typed, logs it out, and touches nobody else', async () => {
    await signedIn({ role: 'ADMIN' })
    const target = await makeUser({ username: 'noisy_user' })
    const bystander = await makeUser()
    await db.project.create({ data: { userId: target.id, name: 'Theirs' } })
    await db.session.create({ data: { sessionToken: 'target-session', userId: target.id, expires: new Date(Date.now() + 60_000) } })
    await db.session.create({ data: { sessionToken: 'bystander-session', userId: bystander.id, expires: new Date(Date.now() + 60_000) } })
    await db.verificationToken.create({ data: { identifier: target.email, token: 't1', expires: new Date(Date.now() + 60_000) } })

    expect(await disableUser({ userId: target.id, confirm: 'wrong' })).toEqual({ ok: false, error: 'Type noisy_user to confirm.' })
    expect(await disableUser({ userId: target.id })).toEqual({ ok: false, error: 'Type noisy_user to confirm.' })
    expect((await db.user.findUniqueOrThrow({ where: { id: target.id } })).disabledAt).toBeNull()

    expect(await disableUser({ userId: target.id, confirm: '  NOISY_user ' })).toEqual(OK)
    expect((await db.user.findUniqueOrThrow({ where: { id: target.id } })).disabledAt).toBeInstanceOf(Date)
    expect((await db.user.findUniqueOrThrow({ where: { id: bystander.id } })).disabledAt).toBeNull()
    expect(await db.session.count({ where: { userId: target.id } })).toBe(0)
    expect(await db.session.count({ where: { userId: bystander.id } })).toBe(1)
    expect(await db.verificationToken.count()).toBe(0)
    expect(await db.project.count({ where: { userId: target.id } })).toBe(1)
    expect(revalidated()).toEqual(REFRESH)

    expect(await enableUser({ userId: target.id })).toEqual(OK)
    expect((await db.user.findUniqueOrThrow({ where: { id: target.id } })).disabledAt).toBeNull()
  })

  it('asks for the email when there is no username, and refuses the caller and unknown ids', async () => {
    const me = await signedIn({ role: 'ADMIN' })
    const fresh = await makeUser({ username: null, email: 'New@Example.com' })
    expect(await disableUser({ userId: fresh.id, confirm: 'nope' })).toEqual({ ok: false, error: 'Type New@Example.com to confirm.' })
    expect(await disableUser({ userId: fresh.id, confirm: 'new@example.com' })).toEqual(OK)
    expect(await disableUser({ userId: me.id, confirm: me.username! })).toEqual({ ok: false, error: 'You cannot disable your own account.' })
    expect(await disableUser({ userId: 'gone', confirm: 'x' })).toEqual({ ok: false, error: 'That account could not be found.' })
    expect(await enableUser({ userId: 'gone' })).toEqual({ ok: false, error: 'That account could not be found.' })
    expect((await db.user.findUniqueOrThrow({ where: { id: me.id } })).disabledAt).toBeNull()
  })
})

describe('deleteUserAsAdmin', () => {
  it('deletes the account and its data after the username is typed, and nobody else’s', async () => {
    await signedIn({ role: 'ADMIN' })
    const target = await makeUser({ username: 'doomed_user' })
    const bystander = await makeUser()
    await db.project.create({ data: { userId: target.id, name: 'Theirs' } })
    await db.project.create({ data: { userId: bystander.id, name: 'Stays' } })
    await db.verificationToken.create({ data: { identifier: target.email, token: 't1', expires: new Date(Date.now() + 60_000) } })
    await db.verificationToken.create({ data: { identifier: bystander.email, token: 't2', expires: new Date(Date.now() + 60_000) } })

    expect(await deleteUserAsAdmin({ userId: target.id, confirm: 'wrong' })).toEqual({ ok: false, error: 'Type doomed_user to confirm.' })
    expect(await deleteUserAsAdmin({ userId: target.id })).toEqual({ ok: false, error: 'Type doomed_user to confirm.' })
    expect(await db.user.count({ where: { id: target.id } })).toBe(1)

    expect(await deleteUserAsAdmin({ userId: target.id, confirm: '  DOOMED_user ' })).toEqual(OK)
    expect(await db.user.count({ where: { id: target.id } })).toBe(0)
    expect(await db.project.count({ where: { userId: target.id } })).toBe(0)
    expect(await db.verificationToken.findMany({ select: { token: true } })).toEqual([{ token: 't2' }])
    expect(await db.project.count({ where: { userId: bystander.id } })).toBe(1)
    expect(revalidated()).toEqual(REFRESH)
  })

  it('asks for the email when the account has no username, and refuses the caller and unknown ids', async () => {
    const me = await signedIn({ role: 'ADMIN' })
    const fresh = await makeUser({ username: null, email: 'New@Example.com' })
    expect(await deleteUserAsAdmin({ userId: fresh.id, confirm: 'nope' })).toEqual({ ok: false, error: 'Type New@Example.com to confirm.' })
    expect(await deleteUserAsAdmin({ userId: fresh.id, confirm: 'new@example.com' })).toEqual(OK)
    expect(await deleteUserAsAdmin({ userId: me.id, confirm: me.username! })).toEqual({ ok: false, error: 'Delete your own account from Settings.' })
    expect(await deleteUserAsAdmin({ userId: 'gone', confirm: 'x' })).toEqual({ ok: false, error: 'That account could not be found.' })
    expect(await db.user.count({ where: { id: me.id } })).toBe(1)
  })
})

describe('community moderation', () => {
  it('hides a project, closing its open reports only, and unhides it', async () => {
    await signedIn({ role: 'ADMIN' })
    const owner = await makeUser()
    const reporter = await makeUser()
    const project = await publicProject(owner.id)
    const other = await publicProject(owner.id, 'Other')
    await db.report.createMany({
      data: [
        { projectId: project.id, reporterId: reporter.id, reason: 'spam' },
        { projectId: project.id, reporterId: reporter.id, reason: 'old', status: 'RESOLVED', resolvedAt: new Date('2020-01-01') },
        { projectId: other.id, reporterId: reporter.id, reason: 'other' },
      ],
    })

    expect(await hideProject({ projectId: project.id })).toEqual(OK)
    const hidden = await db.project.findUniqueOrThrow({ where: { id: project.id } })
    expect(hidden.isPublic).toBe(false)
    expect(hidden.hiddenAt).not.toBeNull()
    const reports = await db.report.findMany({ orderBy: { reason: 'asc' }, select: { reason: true, status: true, resolvedAt: true } })
    expect(reports.map((r) => [r.reason, r.status])).toEqual([['old', 'RESOLVED'], ['other', 'OPEN'], ['spam', 'RESOLVED']])
    expect(reports[0]!.resolvedAt).toEqual(new Date('2020-01-01'))
    expect((await db.project.findUniqueOrThrow({ where: { id: other.id } })).isPublic).toBe(true)
    expect(revalidated()).toEqual(REFRESH)

    expect(await unhideProject({ projectId: project.id })).toEqual(OK)
    const back = await db.project.findUniqueOrThrow({ where: { id: project.id } })
    expect(back.hiddenAt).toBeNull()
    expect(back.isPublic).toBe(false)

    expect(await hideProject({ projectId: 'missing' })).toEqual({ ok: false, error: 'That project could not be found.' })
  })

  it('deletes a project, and dismisses an open report', async () => {
    await signedIn({ role: 'ADMIN' })
    const owner = await makeUser()
    const project = await publicProject(owner.id)
    const stays = await publicProject(owner.id, 'Stays')
    const report = await db.report.create({ data: { projectId: stays.id, reason: 'spam' } })

    expect(await dismissReport({ reportId: report.id })).toEqual(OK)
    expect((await db.report.findUniqueOrThrow({ where: { id: report.id } })).status).toBe('RESOLVED')

    expect(await deleteProjectAsAdmin({ projectId: project.id })).toEqual(OK)
    expect(await db.project.findMany({ select: { id: true } })).toEqual([{ id: stays.id }])
    expect(await deleteProjectAsAdmin({ projectId: project.id })).toEqual({ ok: false, error: 'That project could not be found.' })
  })

  it('resolves only the open colour report it is given', async () => {
    await signedIn({ role: 'ADMIN' })
    const a = await db.paintReport.create({ data: { paintId: 'citadel-mephiston-red', issue: 'too-dark' } })
    const b = await db.paintReport.create({ data: { paintId: 'citadel-mephiston-red', issue: 'too-light' } })
    expect(await resolvePaintReport({ reportId: a.id })).toEqual(OK)
    expect(await db.paintReport.findMany({ orderBy: { issue: 'asc' }, select: { issue: true, status: true } })).toEqual([
      { issue: 'too-dark', status: 'RESOLVED' },
      { issue: 'too-light', status: 'OPEN' },
    ])
    void b
  })
})

describe('approveSubmission', () => {
  it('adds the paint with the admin’s corrections, works out type and finish, and marks it approved', async () => {
    const admin = await signedIn({ role: 'ADMIN' })
    const submitter = await makeUser()
    const s = await pendingSubmission(submitter.id)

    const r = await approveSubmission({ id: s.id, values: { ...submissionValues, name: 'Kantor Blue', range: 'Base' } })
    expect(r).toEqual({ ok: true, data: { paintId: 'citadel-kantor-blue' } })
    const paint = await db.paint.findUniqueOrThrow({ where: { id: 'citadel-kantor-blue' }, include: { range: true } })
    expect(paint).toMatchObject({ brandId: 'citadel', name: 'Kantor Blue', hex: '#02134E', source: 'community', confidence: 'unverified', type: 'paint', finish: 'matt' })
    expect(paint.range?.name).toBe('Base')
    expect(paint.containers).toEqual(['pot'])
    expect(await db.paintSubmission.findUniqueOrThrow({ where: { id: s.id } })).toMatchObject({ status: 'APPROVED', paintId: 'citadel-kantor-blue', reviewedById: admin.id })
    expect(revalidated()).toEqual([...REFRESH, ['/submissions']])
    // The catalogue picks it up straight away on this server.
    expect((await getCatalogue()).byId.has('citadel-kantor-blue')).toBe(true)
  })

  it('keeps a given type and finish, and takes a free id when the usual one is taken', async () => {
    await signedIn({ role: 'ADMIN' })
    const submitter = await makeUser()
    const s = await pendingSubmission(submitter.id, { name: 'Mephiston Red', range: null })
    const r = await approveSubmission({ id: s.id, values: { ...submissionValues, name: 'Mephiston Red', range: '', type: 'contrast' as never, finish: 'gloss' as never } })
    expect(r).toEqual({ ok: true, data: { paintId: 'citadel-mephiston-red-x' } })
    expect(await db.paint.findUniqueOrThrow({ where: { id: 'citadel-mephiston-red-x' } })).toMatchObject({ rangeId: null, type: 'contrast', finish: 'gloss' })
  })

  it('creates a new brand, or uses the listed brand it turns out to be', async () => {
    await signedIn({ role: 'ADMIN' })
    const submitter = await makeUser()
    const fresh = await pendingSubmission(submitter.id, { brandId: null, newBrand: 'Kimera Kolors' })
    expect(await approveSubmission({ id: fresh.id, values: { ...submissionValues, brandId: '', newBrand: 'Kimera Kolors', name: 'Phthalo Blue', range: '' } })).toEqual({
      ok: true,
      data: { paintId: 'kimera-kolors-phthalo-blue' },
    })
    expect(await db.brand.findUniqueOrThrow({ where: { id: 'kimera-kolors' } })).toMatchObject({ name: 'Kimera Kolors', aliases: [] })
    expect(await db.paintSubmission.findUniqueOrThrow({ where: { id: fresh.id } })).toMatchObject({ brandId: 'kimera-kolors', newBrand: null })

    const known = await pendingSubmission(submitter.id, { brandId: null, newBrand: 'gw' })
    expect(await approveSubmission({ id: known.id, values: { ...submissionValues, brandId: '', newBrand: 'GW', name: 'Ultramarines Blue', range: '' } })).toEqual({
      ok: true,
      data: { paintId: 'citadel-ultramarines-blue' },
    })
    expect(await db.brand.count()).toBe(3)
  })

  it('refuses bad values, an unknown brand, and a submission already reviewed or missing', async () => {
    await signedIn({ role: 'ADMIN' })
    const submitter = await makeUser()
    const s = await pendingSubmission(submitter.id)
    expect(await approveSubmission({ id: s.id, values: { ...submissionValues, hex: 'blue' } })).toEqual({ ok: false, error: 'Enter the colour as a hex value, for example #960C09.' })
    expect(await approveSubmission({ id: s.id, values: { ...submissionValues, brandId: 'nobody' } })).toEqual({ ok: false, error: 'That brand is not in the catalogue.' })
    expect(await approveSubmission({ id: 'missing', values: submissionValues })).toEqual({ ok: false, error: 'That submission has already been reviewed.' })
    await db.paintSubmission.update({ where: { id: s.id }, data: { status: 'REJECTED' } })
    expect(await approveSubmission({ id: s.id, values: submissionValues })).toEqual({ ok: false, error: 'That submission has already been reviewed.' })
    expect(await db.paint.count({ where: { source: 'community' } })).toBe(0)
  })
})

describe('rejectSubmission', () => {
  it('rejects a pending submission with a trimmed reason, once', async () => {
    const admin = await signedIn({ role: 'ADMIN' })
    const submitter = await makeUser()
    const s = await pendingSubmission(submitter.id)
    const other = await pendingSubmission(submitter.id, { name: 'Other' })
    expect(await rejectSubmission({ id: s.id, reviewNote: `  ${'x'.repeat(310)} ` })).toEqual(OK)
    const done = await db.paintSubmission.findUniqueOrThrow({ where: { id: s.id } })
    expect(done).toMatchObject({ status: 'REJECTED', reviewNote: 'x'.repeat(300), reviewedById: admin.id })
    expect((await db.paintSubmission.findUniqueOrThrow({ where: { id: other.id } })).status).toBe('PENDING')
    expect(revalidated()).toEqual([...REFRESH, ['/submissions']])
    expect(await rejectSubmission({ id: s.id, reviewNote: '' })).toEqual({ ok: false, error: 'That submission has already been reviewed.' })

    expect(await rejectSubmission({ id: other.id, reviewNote: '   ' })).toEqual(OK)
    expect((await db.paintSubmission.findUniqueOrThrow({ where: { id: other.id } })).reviewNote).toBeNull()
    const third = await pendingSubmission(submitter.id, { name: 'Third' })
    expect(await rejectSubmission({ id: third.id } as never)).toEqual(OK)
  })
})
describe('mutation guards: ids, refreshes and scope of the updates', () => {
  it('accepts an id of exactly 40 characters', async () => {
    await signedIn({ role: 'ADMIN' })
    const id = 'x'.repeat(40)
    expect(await hideProject({ projectId: id })).toEqual({ ok: false, error: 'That project could not be found.' })
    expect(await unhideProject({ projectId: id })).toEqual(OK)
    expect(await dismissReport({ reportId: id })).toEqual(OK)
    expect(await resolvePaintReport({ reportId: id })).toEqual(OK)
    expect(await deleteProjectAsAdmin({ projectId: id })).toEqual({ ok: false, error: 'That project could not be found.' })
    expect(await enableUser({ userId: id })).toEqual({ ok: false, error: 'That account could not be found.' })
    expect(await disableUser({ userId: id })).toEqual({ ok: false, error: 'That account could not be found.' })
    expect(await deleteUserAsAdmin({ userId: id })).toEqual({ ok: false, error: 'That account could not be found.' })
    expect(await rejectSubmission({ id, reviewNote: '' })).toEqual({ ok: false, error: 'That submission has already been reviewed.' })
    expect(await approveSubmission({ id, values: submissionValues })).toEqual({ ok: false, error: 'That submission has already been reviewed.' })
  })

  it('a missing confirmation never matches, whatever the username is', async () => {
    await signedIn({ role: 'ADMIN' })
    const target = await makeUser({ username: 'Not a username!' })
    expect(await deleteUserAsAdmin({ userId: target.id })).toEqual({ ok: false, error: 'Type Not a username! to confirm.' })
    expect(await deleteUserAsAdmin({ userId: target.id, confirm: undefined })).toEqual({ ok: false, error: 'Type Not a username! to confirm.' })
    expect(await db.user.count({ where: { id: target.id } })).toBe(1)
  })

  it('unhides only the given project, and refreshes the admin and explore pages', async () => {
    await signedIn({ role: 'ADMIN' })
    const owner = await makeUser()
    const a = await publicProject(owner.id, 'Alpha')
    const b = await publicProject(owner.id, 'Beta')
    await hideProject({ projectId: a.id })
    await hideProject({ projectId: b.id })
    vi.mocked(revalidatePath).mockClear()
    expect(await unhideProject({ projectId: a.id })).toEqual(OK)
    expect(revalidated()).toEqual(REFRESH)
    expect((await db.project.findUniqueOrThrow({ where: { id: a.id } })).hiddenAt).toBeNull()
    expect((await db.project.findUniqueOrThrow({ where: { id: b.id } })).hiddenAt).not.toBeNull()
  })

  it('deleting a project refreshes the admin and explore pages', async () => {
    await signedIn({ role: 'ADMIN' })
    const project = await publicProject((await makeUser()).id)
    expect(await deleteProjectAsAdmin({ projectId: project.id })).toEqual(OK)
    expect(revalidated()).toEqual(REFRESH)
  })

  it('dismisses only the given open report, once, and refreshes', async () => {
    await signedIn({ role: 'ADMIN' })
    const project = await publicProject((await makeUser()).id)
    const a = await db.report.create({ data: { projectId: project.id, reason: 'a' } })
    const b = await db.report.create({ data: { projectId: project.id, reason: 'b' } })
    expect(await dismissReport({ reportId: a.id })).toEqual(OK)
    expect(revalidated()).toEqual(REFRESH)
    const first = await db.report.findUniqueOrThrow({ where: { id: a.id } })
    expect(first.status).toBe('RESOLVED')
    expect(first.resolvedAt).toBeInstanceOf(Date)
    expect(await db.report.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ status: 'OPEN', resolvedAt: null })

    // A report that is already resolved keeps its resolution time.
    await db.report.update({ where: { id: b.id }, data: { status: 'RESOLVED', resolvedAt: new Date('2020-01-01') } })
    const c = await db.report.create({ data: { projectId: project.id, reason: 'c' } })
    expect(await dismissReport({ reportId: c.id })).toEqual(OK)
    expect((await db.report.findUniqueOrThrow({ where: { id: b.id } })).resolvedAt).toEqual(new Date('2020-01-01'))
    expect(await dismissReport({ reportId: b.id })).toEqual(OK)
    expect((await db.report.findUniqueOrThrow({ where: { id: b.id } })).resolvedAt).toEqual(new Date('2020-01-01'))
  })

  it('resolves a colour report with a time, and refreshes', async () => {
    await signedIn({ role: 'ADMIN' })
    const a = await db.paintReport.create({ data: { paintId: 'citadel-mephiston-red', issue: 'too-dark' } })
    const old = await db.paintReport.create({ data: { paintId: 'citadel-mephiston-red', issue: 'too-light', status: 'RESOLVED', resolvedAt: new Date('2020-01-01') } })
    expect(await resolvePaintReport({ reportId: a.id })).toEqual(OK)
    expect(revalidated()).toEqual(REFRESH)
    expect((await db.paintReport.findUniqueOrThrow({ where: { id: a.id } })).resolvedAt).toBeInstanceOf(Date)
    expect(await resolvePaintReport({ reportId: old.id })).toEqual(OK)
    expect((await db.paintReport.findUniqueOrThrow({ where: { id: old.id } })).resolvedAt).toEqual(new Date('2020-01-01'))
  })

  it('a rejection with no note leaves the note empty', async () => {
    await signedIn({ role: 'ADMIN' })
    const s = await pendingSubmission((await makeUser()).id)
    expect(await rejectSubmission({ id: s.id } as never)).toEqual(OK)
    expect((await db.paintSubmission.findUniqueOrThrow({ where: { id: s.id } })).reviewNote).toBeNull()
  })

  it('approving makes the catalogue reload at once, even when it was already loaded', async () => {
    await signedIn({ role: 'ADMIN' })
    expect((await getCatalogue()).byId.has('citadel-kantor-blue')).toBe(false)
    const s = await pendingSubmission((await makeUser()).id)
    await approveSubmission({ id: s.id, values: submissionValues })
    expect((await getCatalogue()).byId.has('citadel-kantor-blue')).toBe(true)
  })
})
