import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'
import { accountSummary } from '@/server/queries/account'
import { adminColourReports, adminCommunity, adminOverview, adminUsers } from '@/server/queries/admin'
import { collectionCheck, isInCollection, listCollection, ownedForSession, ownedPaintIds } from '@/server/queries/collection'
import { getCatalogue, recheckCatalogue } from '@/server/queries/paints'
import { listMySubmissions, listSubmissions } from '@/server/queries/submissions'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue, signInAs } from './fixtures'

const RED = 'citadel-mephiston-red'
const GREEN = 'citadel-caliban-green'
const FLAT_RED = 'vallejo-70-957'

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

describe('the catalogue', () => {
  it('loads every paint with its brand, aliases and range, and brands by name', async () => {
    const catalogue = await getCatalogue()
    expect(catalogue.brands).toEqual([{ id: 'citadel', name: 'Citadel' }, { id: 'vallejo', name: 'Vallejo' }])
    expect(catalogue.paints).toHaveLength(8)
    expect(catalogue.byId.get(RED)).toMatchObject({ brand: 'citadel', brandName: 'Citadel', brandAliases: ['Games Workshop', 'GW'], range: 'Base', code: null, hex: '#9A1115', type: 'paint', finish: 'matt', containers: [] })
    expect(catalogue.byId.get(FLAT_RED)).toMatchObject({ brandName: 'Vallejo', brandAliases: [], code: '70.957', range: 'Model Color' })
  })

  it('keeps a paint with no range, and sees changes after a recheck', async () => {
    expect((await getCatalogue()).paints).toHaveLength(8)
    await db.paint.create({ data: { id: 'citadel-plain', brandId: 'citadel', name: 'Plain', hex: '#808080', labL: 53.6, labA: 0, labB: 0, source: 'test' } })
    expect((await getCatalogue()).byId.has('citadel-plain')).toBe(false) // still cached
    recheckCatalogue()
    expect((await getCatalogue()).byId.get('citadel-plain')).toMatchObject({ range: null, type: null, finish: null })

    // A renamed brand changes the version too.
    await db.brand.update({ where: { id: 'vallejo' }, data: { aliases: ['Acrylicos Vallejo'] } })
    recheckCatalogue()
    expect((await getCatalogue()).byId.get(FLAT_RED)!.brandAliases).toEqual(['Acrylicos Vallejo'])
  })

  it('is empty with an empty database', async () => {
    await resetDatabase()
    expect(await getCatalogue()).toMatchObject({ paints: [], brands: [] })
  })
})

describe('accountSummary', () => {
  it('counts what the account holds, and whether it logs in with Google', async () => {
    const me = await makeUser({ email: 'me@example.com' })
    const other = await makeUser()
    const p = await db.project.create({ data: { userId: me.id, name: 'P' } })
    await db.palette.createMany({ data: [{ projectId: p.id, name: 'A', paintIds: [] }, { projectId: p.id, name: 'B', paintIds: [] }] })
    await db.project.create({ data: { userId: other.id, name: 'Theirs' } })
    await db.collectionItem.create({ data: { userId: me.id, paintId: RED } })

    expect(await accountSummary(me.id)).toEqual({ email: 'me@example.com', since: me.createdAt, google: false, projects: 1, palettes: 2, collection: 1 })
    await db.account.create({ data: { userId: me.id, type: 'oidc', provider: 'google', providerAccountId: 'g-1' } })
    expect((await accountSummary(me.id)).google).toBe(true)
  })
})

describe('admin reads', () => {
  it('overview counts everything, with the newest accounts first', async () => {
    const owner = await makeUser({ role: 'ADMIN' })
    const second = await makeUser()
    const p = await db.project.create({ data: { userId: owner.id, name: 'P', isPublic: true, slug: 'p-abcde' } })
    await db.project.create({ data: { userId: owner.id, name: 'Hidden', isPublic: true, slug: 'h-abcde', hiddenAt: new Date() } })
    await db.palette.create({ data: { projectId: p.id, name: 'A', paintIds: [] } })
    await db.collectionItem.create({ data: { userId: owner.id, paintId: RED } })
    await db.paintSubmission.createMany({ data: [{ userId: second.id, brandId: 'citadel', name: 'X', hex: '#000000' }, { userId: second.id, brandId: 'citadel', name: 'Y', hex: '#000000', status: 'REJECTED' }] })
    await db.report.createMany({ data: [{ projectId: p.id, reason: 'spam' }, { projectId: p.id, reason: 'old', status: 'RESOLVED' }] })
    await db.paint.create({ data: { id: 'citadel-community', brandId: 'citadel', name: 'Community', hex: '#808080', labL: 53.6, labA: 0, labB: 0, source: 'community' } })
    await signInAs(owner)

    const o = await adminOverview()
    expect(o).toMatchObject({ users: 2, admins: 1, projects: 2, publicProjects: 1, palettes: 1, collection: 1, pending: 1, reports: 1, communityPaints: 1 })
    expect(o.recent.map((u) => u.id)).toEqual([second.id, owner.id])
  })

  it('finds users by username or email, ignoring case, and treats _ and % as letters', async () => {
    const admin = await makeUser({ username: 'a_b', email: 'first@example.com', role: 'ADMIN' })
    await signInAs(admin)
    await makeUser({ username: 'axb', email: 'second@example.com' })
    await makeUser({ username: 'cee', email: 'Third@Example.com' })
    expect((await adminUsers('')).total).toBe(3)
    expect((await adminUsers('A_B')).rows.map((r) => r.username)).toEqual(['a_b'])
    expect((await adminUsers('%')).total).toBe(0)
    expect((await adminUsers('third@')).rows).toEqual([expect.objectContaining({ username: 'cee', role: 'USER', _count: { projects: 0, submissions: 0 } })])
  })

  it('community lists open reports oldest first, public projects and hidden ones', async () => {
    const owner = await makeUser({ username: 'owner_one', role: 'ADMIN' })
    await signInAs(owner)
    const reporter = await makeUser({ username: 'reporter_one' })
    const p = await db.project.create({ data: { userId: owner.id, name: 'Shown', isPublic: true, slug: 's-abcde', publishedAt: new Date() } })
    const h = await db.project.create({ data: { userId: owner.id, name: 'Hidden', slug: 'h-abcde', hiddenAt: new Date() } })
    await db.report.create({ data: { projectId: p.id, reporterId: reporter.id, reason: 'second', createdAt: new Date('2025-02-01') } })
    await db.report.create({ data: { projectId: p.id, reason: 'first', createdAt: new Date('2025-01-01') } })
    await db.report.create({ data: { projectId: p.id, reason: 'done', status: 'RESOLVED' } })

    const c = await adminCommunity()
    expect(c.reports.map((r) => [r.reason, r.reporter?.username ?? null, r.project.name])).toEqual([['first', null, 'Shown'], ['second', 'reporter_one', 'Shown']])
    expect(c.publicProjects).toEqual([expect.objectContaining({ id: p.id, _count: { palettes: 0, reports: 3 }, user: { username: 'owner_one' } })])
    expect(c.hidden.map((x) => x.id)).toEqual([h.id])
  })

  it('colour reports come with their paint and how many open reports it has', async () => {
    const reporter = await makeUser({ username: 'reporter_one', role: 'ADMIN' })
    await signInAs(reporter)
    await db.paintReport.create({ data: { paintId: RED, reporterId: reporter.id, issue: 'too-dark', createdAt: new Date('2025-01-01') } })
    await db.paintReport.create({ data: { paintId: RED, issue: 'too-light', createdAt: new Date('2025-01-02') } })
    await db.paintReport.create({ data: { paintId: 'retired-paint', issue: 'other', note: 'gone?', createdAt: new Date('2025-01-03') } })
    await db.paintReport.create({ data: { paintId: GREEN, issue: 'wrong-colour', status: 'RESOLVED', resolvedAt: new Date() } })

    const r = await adminColourReports()
    expect(r.open.map((x) => [x.issue, x.samePaint, x.paint?.name ?? null, x.reporter?.username ?? null])).toEqual([
      ['too-dark', 2, 'Mephiston Red', 'reporter_one'],
      ['too-light', 2, 'Mephiston Red', null],
      ['other', 1, null, null],
    ])
    expect(r.open[0]!.paint).toEqual({ id: RED, name: 'Mephiston Red', brandName: 'Citadel', range: 'Base', code: null, hex: '#9A1115', type: 'paint' })
    expect(r.resolved.map((x) => x.paint?.name)).toEqual(['Caliban Green'])
  })
})

describe('collection reads', () => {
  it('lists the owner’s paints by brand and name, and counts retired ones', async () => {
    const me = await makeUser()
    await db.collectionItem.createMany({ data: [FLAT_RED, RED, GREEN, 'retired-paint'].map((paintId) => ({ userId: me.id, paintId })) })
    await db.collectionItem.create({ data: { userId: (await makeUser()).id, paintId: 'citadel-nuln-oil' } })

    const c = await listCollection(me.id)
    expect(c.paints.map((p) => p.id)).toEqual([GREEN, RED, FLAT_RED])
    expect(c.missing).toBe(1)
    expect(c.paints[0]).toEqual({ id: GREEN, name: 'Caliban Green', brandName: 'Citadel', range: 'Base', code: null, hex: '#00401F', type: 'paint', finish: 'matt' })
    expect(await isInCollection(me.id, RED)).toBe(true)
    expect(await isInCollection(me.id, 'citadel-nuln-oil')).toBe(false)
    expect([...(await ownedPaintIds(me.id))].sort()).toEqual([GREEN, RED, 'retired-paint', FLAT_RED].sort())
  })

  it('checks paints against the collection, with owned stand-ins', async () => {
    const me = await makeUser()
    await db.collectionItem.create({ data: { userId: me.id, paintId: FLAT_RED } })
    const check = await collectionCheck(me.id, [RED, FLAT_RED, 'retired-paint'])
    expect(check[FLAT_RED]).toEqual({ owned: true })
    expect(check[RED]).toMatchObject({ owned: false, standIns: [expect.objectContaining({ id: FLAT_RED, brandName: 'Vallejo' })] })
    expect(check['retired-paint']).toBeUndefined()
  })

  it('reads owned paints only for a full account’s session', async () => {
    const me = await makeUser()
    await db.collectionItem.create({ data: { userId: me.id, paintId: RED } })
    expect(await ownedForSession(null)).toBeNull()
    expect(await ownedForSession({ user: { id: me.id, username: null } })).toBeNull()
    expect(await ownedForSession({ user: {} })).toBeNull()
    expect([...(await ownedForSession({ user: { id: me.id, username: me.username } }))!]).toEqual([RED])
  })
})

describe('submission reads', () => {
  it('lists the caller’s submissions newest first, with brand names and live paint links', async () => {
    const me = await makeUser()
    const other = await makeUser()
    await db.paintSubmission.create({ data: { userId: me.id, brandId: 'citadel', name: 'Approved', hex: '#000000', status: 'APPROVED', paintId: RED, createdAt: new Date('2025-01-01') } })
    await db.paintSubmission.create({ data: { userId: me.id, brandId: 'citadel', name: 'Approved then removed', hex: '#000000', status: 'APPROVED', paintId: 'retired-paint', createdAt: new Date('2025-01-02') } })
    await db.paintSubmission.create({ data: { userId: me.id, brandId: null, newBrand: 'Kimera', name: 'New brand', hex: '#000000', createdAt: new Date('2025-01-03') } })
    await db.paintSubmission.create({ data: { userId: me.id, brandId: 'gone-brand', name: 'Brand removed', hex: '#000000', createdAt: new Date('2025-01-04') } })
    await db.paintSubmission.create({ data: { userId: other.id, brandId: 'citadel', name: 'Theirs', hex: '#000000' } })

    const mine = await listMySubmissions(me.id)
    expect(mine.map((s) => [s.name, s.brandName, s.paintId])).toEqual([
      ['Brand removed', 'gone-brand', null],
      ['New brand', 'Kimera (new brand)', null],
      ['Approved then removed', 'Citadel', null],
      ['Approved', 'Citadel', RED],
    ])
    expect(mine[0]).not.toHaveProperty('submitter')
  })

  it('lists submissions by status for admins: pending oldest first, others newest first, with the submitter', async () => {
    const named = await makeUser({ username: 'painter_one', role: 'ADMIN' })
    await signInAs(named)
    const unnamed = await makeUser({ username: null })
    await db.paintSubmission.create({ data: { userId: named.id, brandId: 'citadel', name: 'Second', hex: '#000000', createdAt: new Date('2025-01-02') } })
    await db.paintSubmission.create({ data: { userId: unnamed.id, brandId: 'citadel', name: 'First', hex: '#000000', createdAt: new Date('2025-01-01') } })
    await db.paintSubmission.create({ data: { userId: named.id, brandId: 'citadel', name: 'Old reject', hex: '#000000', status: 'REJECTED', createdAt: new Date('2024-01-01') } })
    await db.paintSubmission.create({ data: { userId: named.id, brandId: 'citadel', name: 'New reject', hex: '#000000', status: 'REJECTED', createdAt: new Date('2025-06-01') } })

    expect((await listSubmissions('PENDING')).map((s) => [s.name, s.submitter])).toEqual([['First', 'someone'], ['Second', 'painter_one']])
    expect((await listSubmissions('REJECTED')).map((s) => s.name)).toEqual(['New reject', 'Old reject'])
    expect(await listSubmissions('APPROVED')).toEqual([])
  })
})
