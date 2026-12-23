import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'
import { adminColourReports, adminCommunity, adminNavCounts, adminOverview, adminUsers, userDataExport } from '@/server/queries/admin'
import { listSubmissions } from '@/server/queries/submissions'

import { resetDatabase } from './db'
import { makeUser, navigation, seedCatalogue, signedIn, signInAs } from './fixtures'

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

const day = (n: number) => new Date(Date.UTC(2024, 0, n))

const adminReads: Array<[string, () => Promise<unknown>]> = [
  ['navigation counts', adminNavCounts],
  ['overview', adminOverview],
  ['users', () => adminUsers('')],
  ['community', adminCommunity],
  ['colour reports', adminColourReports],
  ['submissions', () => listSubmissions('PENDING')],
  ['user export', () => userDataExport('missing')],
]

describe('admin read authorization', () => {
  it.each(adminReads)('%s refuses a visitor', async (_name, read) => {
    expect(await navigation(read)).toBe('not found')
  })

  it.each(adminReads)('%s refuses a normal account', async (_name, read) => {
    await signedIn()
    expect(await navigation(read)).toBe('not found')
  })
})

describe('adminUsers', () => {
  it('lists the newest accounts first, with exactly the selected fields', async () => {
    const old = await makeUser({ username: 'old_one', email: 'old@example.com' })
    const mid = await makeUser({ username: 'mid_one', email: 'mid@example.com', role: 'ADMIN' })
    const recent = await makeUser({ username: 'new_one', email: 'new@example.com' })
    await db.user.update({ where: { id: old.id }, data: { createdAt: day(1) } })
    await db.user.update({ where: { id: mid.id }, data: { createdAt: day(2) } })
    await db.user.update({ where: { id: recent.id }, data: { createdAt: day(3) } })
    await db.project.create({ data: { userId: mid.id, name: 'P' } })
    await signInAs(mid)

    expect(await adminUsers('')).toEqual({
      total: 3,
      rows: [
        { id: recent.id, username: 'new_one', email: 'new@example.com', role: 'USER', disabledAt: null, createdAt: day(3), _count: { projects: 0, submissions: 0 } },
        { id: mid.id, username: 'mid_one', email: 'mid@example.com', role: 'ADMIN', disabledAt: null, createdAt: day(2), _count: { projects: 1, submissions: 0 } },
        { id: old.id, username: 'old_one', email: 'old@example.com', role: 'USER', disabledAt: null, createdAt: day(1), _count: { projects: 0, submissions: 0 } },
      ],
    })
  })
})

describe('adminCommunity', () => {
  it('paginates the open report queue', async () => {
    const admin = await makeUser({ role: 'ADMIN' })
    await signInAs(admin)
    const owner = await makeUser()
    const p = await db.project.create({ data: { userId: owner.id, name: 'P' } })
    await db.report.createMany({ data: Array.from({ length: 51 }, (_, i) => ({ projectId: p.id, reason: `R${i}` })) })
    const first = await adminCommunity(1)
    const second = await adminCommunity(2)
    expect([first.reports.length, first.reportsTotal, first.reportPages]).toEqual([50, 51, 2])
    expect([second.reports.length, second.reportPage]).toEqual([1, 2])
  })

  it('lists open reports oldest first, public projects by publication and hidden ones by hide time, newest first', async () => {
    const owner = await makeUser({ username: 'owner', role: 'ADMIN' })
    await signInAs(owner)
    const reporter = await makeUser({ username: 'reporter' })
    const mk = (name: string, over: Record<string, unknown> = {}) =>
      db.project.create({ data: { userId: owner.id, name, slug: `${name}-slug`, ...over } })

    const p1 = await mk('first', { isPublic: true, publishedAt: day(1) })
    const p2 = await mk('second', { isPublic: true, publishedAt: day(2) })
    const h1 = await mk('hid1', { hiddenAt: day(5) })
    const h2 = await mk('hid2', { hiddenAt: day(6) })

    const r1 = await db.report.create({ data: { projectId: p1.id, reporterId: reporter.id, reason: 'early', createdAt: day(1) } })
    const r2 = await db.report.create({ data: { projectId: p2.id, reporterId: null, reason: 'late', createdAt: day(2) } })
    await db.report.create({ data: { projectId: p2.id, reason: 'done', status: 'RESOLVED', createdAt: day(3) } })
    await db.palette.create({ data: { projectId: p2.id, name: 'Pal', paintIds: ['a', 'b'] } })

    expect(await adminCommunity()).toEqual({
      reports: [
        {
          id: r1.id,
          reason: 'early',
          createdAt: day(1),
          reporter: { username: 'reporter' },
          project: { id: p1.id, name: 'first', slug: 'first-slug', isPublic: true, user: { username: 'owner' } },
        },
        {
          id: r2.id,
          reason: 'late',
          createdAt: day(2),
          reporter: null,
          project: { id: p2.id, name: 'second', slug: 'second-slug', isPublic: true, user: { username: 'owner' } },
        },
      ],
      reportsTotal: 2,
      reportPage: 1,
      reportPages: 1,
      publicProjects: [
        { id: p2.id, name: 'second', slug: 'second-slug', publishedAt: day(2), user: { username: 'owner' }, _count: { palettes: 1, reports: 2 } },
        { id: p1.id, name: 'first', slug: 'first-slug', publishedAt: day(1), user: { username: 'owner' }, _count: { palettes: 0, reports: 1 } },
      ],
      hidden: [
        { id: h2.id, name: 'hid2', hiddenAt: day(6), user: { username: 'owner' } },
        { id: h1.id, name: 'hid1', hiddenAt: day(5), user: { username: 'owner' } },
      ],
    })
  })
})

describe('adminColourReports', () => {
  it('paginates open reports and keeps the total per paint', async () => {
    const admin = await makeUser({ role: 'ADMIN' })
    await signInAs(admin)
    await db.paintReport.createMany({ data: Array.from({ length: 51 }, (_, i) => ({ paintId: 'citadel-mephiston-red', issue: i % 2 ? 'too-dark' : 'too-light' })) })
    const first = await adminColourReports(1)
    const second = await adminColourReports(2)
    expect([first.open.length, first.openTotal, first.openPages, first.open[0]!.samePaint]).toEqual([50, 51, 2, 51])
    expect([second.open.length, second.openPage, second.open[0]!.samePaint]).toEqual([1, 2, 51])
  })

  it('lists open reports oldest first and resolved ones by resolution time, newest first, with the paint', async () => {
    const reporter = await makeUser({ username: 'rep', role: 'ADMIN' })
    await signInAs(reporter)
    const mk = (issue: string, over: Record<string, unknown>) =>
      db.paintReport.create({ data: { paintId: 'citadel-mephiston-red', reporterId: reporter.id, issue, ...over } })
    // Created newest first, so the order seen comes from the query and not from insertion.
    const o2 = await mk('too-light', { createdAt: day(2), reporterId: null })
    const o1 = await mk('too-dark', { createdAt: day(1), suggestedHex: '#B01C20', note: 'n' })
    const x1 = await mk('wrong-colour', { status: 'RESOLVED', createdAt: day(1), resolvedAt: day(10) })
    const x2 = await mk('other', { status: 'RESOLVED', createdAt: day(2), resolvedAt: day(11), paintId: 'gone-paint' })

    const paint = { id: 'citadel-mephiston-red', name: 'Mephiston Red', brandName: 'Citadel', range: 'Base', code: null, hex: '#9A1115', type: 'paint' }
    const row = (r: typeof o1, extra: Record<string, unknown>) => ({
      id: r.id,
      paintId: r.paintId,
      issue: r.issue,
      suggestedHex: r.suggestedHex,
      note: r.note,
      createdAt: r.createdAt,
      resolvedAt: r.resolvedAt,
      reporter: { username: 'rep' },
      ...extra,
    })
    expect(await adminColourReports()).toEqual({
      open: [row(o1, { paint, samePaint: 2 }), row(o2, { paint, samePaint: 2, reporter: null })],
      openTotal: 2,
      openPage: 1,
      openPages: 1,
      resolved: [row(x2, { paint: null, resolvedAt: day(11) }), row(x1, { paint, resolvedAt: day(10) })],
    })
  })
})

describe('listSubmissions', () => {
  it('shows the submitter by username, and only that, from the user', async () => {
    const named = await makeUser({ username: 'namer', role: 'ADMIN' })
    await signInAs(named)
    const unnamed = await makeUser({ username: null })
    const a = await db.paintSubmission.create({ data: { userId: named.id, brandId: 'citadel', name: 'A', hex: '#000000', createdAt: day(1) } })
    const b = await db.paintSubmission.create({ data: { userId: unnamed.id, newBrand: 'Kimera', name: 'B', hex: '#000000', createdAt: day(2) } })
    const rows = await listSubmissions('PENDING')
    expect(rows.map((r) => [r.id, r.submitter, r.brandName])).toEqual([
      [a.id, 'namer', 'Citadel'],
      [b.id, 'someone', 'Kimera (new brand)'],
    ])
    expect(Object.keys(rows[0]!).sort()).not.toContain('user')
  })
})
