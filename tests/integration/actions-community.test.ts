import { Prisma } from '@prisma/client'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/lib/db'
import { OPEN_REPORTS_MAX } from '@/lib/report-limits'
import { NAME_MAX, PROJECTS_MAX } from '@/lib/validations/palette'
import { copyProject, reportProject, setProjectVisibility } from '@/server/actions/community'

import { resetDatabase } from './db'
import { makeUser, signedIn, signInAs } from './fixtures'
import { revalidated } from './request'

const NOT_LOGGED_IN = { ok: false, error: 'You need to be logged in with a username to do that.' }
const NOT_FOUND = { ok: false, error: 'That project could not be found. It may be private now.' }

beforeEach(resetDatabase)
afterEach(() => vi.restoreAllMocks())
afterAll(() => db.$disconnect())

async function project(userId: string, over: Partial<{ name: string; isPublic: boolean; slug: string | null; hiddenAt: Date | null; showNotes: boolean; description: string | null; publishedAt: Date | null }> = {}) {
  return db.project.create({ data: { userId, name: 'Cadians', ...over } })
}

describe('without a full account', () => {
  const calls: Array<[string, () => Promise<unknown>]> = [
    ['setProjectVisibility', () => setProjectVisibility({ id: 'x', isPublic: true, showNotes: true })],
    ['copyProject', () => copyProject({ slug: 'x' })],
    ['reportProject', () => reportProject({ slug: 'x', reason: 'spam spam' })],
  ]
  it.each(calls)('%s refuses a visitor and a new account', async (_name, call) => {
    await signInAs(null)
    expect(await call()).toEqual(NOT_LOGGED_IN)
    await signedIn({ username: null })
    expect(await call()).toEqual(NOT_LOGGED_IN)
    expect(revalidated()).toEqual([])
  })
})

describe('setProjectVisibility', () => {
  it('makes a project public with a lasting address, and private again', async () => {
    const me = await signedIn()
    const p = await project(me.id, { name: 'Death Korps of Krieg' })
    const r = await setProjectVisibility({ id: p.id, isPublic: true, showNotes: false })
    expect(r.ok).toBe(true)
    const slug = r.ok ? r.data.slug! : ''
    expect(slug).toMatch(/^death-korps-of-krieg-[a-km-np-z2-9]{5}$/)
    const shared = await db.project.findUniqueOrThrow({ where: { id: p.id } })
    expect(shared).toMatchObject({ isPublic: true, showNotes: false, slug })
    expect(shared.publishedAt).not.toBeNull()
    expect(revalidated()).toEqual([[`/projects/${p.id}`], ['/explore'], [`/p/${slug}`]])

    // Private, then public again: the same address, and the first publish date is kept.
    expect(await setProjectVisibility({ id: p.id, isPublic: false, showNotes: true })).toEqual({ ok: true, data: { slug } })
    expect(await db.project.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ isPublic: false, showNotes: true, slug })
    expect(await setProjectVisibility({ id: p.id, isPublic: true, showNotes: true })).toEqual({ ok: true, data: { slug } })
    expect((await db.project.findUniqueOrThrow({ where: { id: p.id } })).publishedAt).toEqual(shared.publishedAt)
  })

  it('keeps a never-shared project without an address when it stays private', async () => {
    const me = await signedIn()
    const p = await project(me.id)
    expect(await setProjectVisibility({ id: p.id, isPublic: false, showNotes: false })).toEqual({ ok: true, data: { slug: null } })
    expect(revalidated()).toEqual([[`/projects/${p.id}`], ['/explore']])
  })

  it('tries another address when one is taken, and gives up after five', async () => {
    const me = await signedIn()
    const taken = await project(me.id, { name: 'Same', slug: 'same-aaaaa' })
    const p = await project(me.id, { name: 'Same' })
    // slugTag draws five characters; 0 gives "aaaaa", 0.99 gives "99999".
    const draws = [...Array(10).fill(0), ...Array(5).fill(0.99)]
    vi.spyOn(Math, 'random').mockImplementation(() => draws.shift() ?? 0.5)
    expect(await setProjectVisibility({ id: p.id, isPublic: true, showNotes: true })).toEqual({ ok: true, data: { slug: 'same-99999' } })

    const q = await project(me.id, { name: 'Same' })
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    random.mockClear()
    await expect(setProjectVisibility({ id: q.id, isPublic: true, showNotes: true })).rejects.toMatchObject({ code: 'P2002' })
    expect((await db.project.findUniqueOrThrow({ where: { id: q.id } })).isPublic).toBe(false)
    // Exactly five addresses were tried, at five random characters each.
    expect(random).toHaveBeenCalledTimes(25)
    void taken
  })

  it('rethrows an error that is not an address clash straight away', async () => {
    const me = await signedIn()
    const p = await project(me.id)
    const failures = [new Error('database down'), new Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: 'test' })]
    // Prisma's model methods cannot be spied on and restored, so swap this one by hand.
    const model = db.project as unknown as { update: unknown }
    const original = model.update
    try {
      for (const failure of failures) {
        const update = vi.fn().mockRejectedValue(failure)
        model.update = update
        await expect(setProjectVisibility({ id: p.id, isPublic: true, showNotes: true })).rejects.toBe(failure)
        expect(update).toHaveBeenCalledTimes(1)
      }
    } finally {
      model.update = original
    }
    expect(await db.project.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ isPublic: false, slug: null })
  })

  it('refuses a hidden project, someone else’s project and bad input', async () => {
    const me = await signedIn()
    const other = await makeUser()
    const hidden = await project(me.id, { hiddenAt: new Date() })
    const theirs = await project(other.id)
    expect(await setProjectVisibility({ id: hidden.id, isPublic: true, showNotes: true })).toEqual({ ok: false, error: 'A moderator hid this project, so it cannot be made public again.' })
    expect(await setProjectVisibility({ id: hidden.id, isPublic: false, showNotes: false })).toMatchObject({ ok: true })
    expect(await setProjectVisibility({ id: theirs.id, isPublic: true, showNotes: true })).toEqual({ ok: false, error: 'That project could not be found.' })
    expect(await setProjectVisibility({ id: theirs.id, isPublic: 'yes' as never, showNotes: true })).toMatchObject({ ok: false })
    expect(await db.project.findUniqueOrThrow({ where: { id: theirs.id } })).toMatchObject({ isPublic: false, slug: null })
  })
})

describe('copyProject', () => {
  it('copies a public project with its palettes in order, and notes only when shown', async () => {
    const owner = await makeUser({ username: 'krieg_fan' })
    const source = await project(owner.id, { name: 'Krieg', isPublic: true, slug: 'krieg-abcde', description: 'Muddy', showNotes: true })
    // Created newest first, so the copy must sort them rather than keep the order they were stored in.
    await db.palette.create({ data: { projectId: source.id, name: 'Second', paintIds: ['c', 'd'], createdAt: new Date('2024-01-02') } })
    await db.palette.create({ data: { projectId: source.id, name: 'First', paintIds: ['a', 'b'], harmony: 'analogous', notes: { a: 'base', gone: 'x' }, createdAt: new Date('2024-01-01') } })
    const me = await signedIn()

    const r = await copyProject({ slug: 'krieg-abcde' })
    expect(r.ok).toBe(true)
    const copy = await db.project.findUniqueOrThrow({ where: { id: r.ok ? r.data.id : '' }, include: { palettes: { orderBy: { createdAt: 'asc' } } } })
    expect(copy).toMatchObject({ userId: me.id, name: 'Krieg (from krieg_fan)', description: 'Muddy', isPublic: false, slug: null })
    expect(copy.palettes.map((p) => [p.name, p.paintIds, p.harmony, p.notes])).toEqual([
      ['First', ['a', 'b'], 'analogous', { a: 'base' }],
      ['Second', ['c', 'd'], null, {}],
    ])
    expect(revalidated()).toEqual([['/projects']])

    await db.project.update({ where: { id: source.id }, data: { showNotes: false } })
    const again = await copyProject({ slug: 'krieg-abcde' })
    const second = await db.palette.findFirstOrThrow({ where: { projectId: again.ok ? again.data.id : '', name: 'First' } })
    expect(second.notes).toEqual({})
  })

  it('shortens a long name and names an owner without a username', async () => {
    const owner = await makeUser({ username: null })
    await project(owner.id, { name: 'x'.repeat(NAME_MAX), isPublic: true, slug: 'long-abcde' })
    await signedIn()
    const r = await copyProject({ slug: 'long-abcde' })
    const copy = await db.project.findUniqueOrThrow({ where: { id: r.ok ? r.data.id : '' } })
    expect(copy.name).toBe('x'.repeat(NAME_MAX))
    await db.project.update({ where: { slug: 'long-abcde' }, data: { name: 'Short' } })
    const r2 = await copyProject({ slug: 'long-abcde' })
    expect((await db.project.findUniqueOrThrow({ where: { id: r2.ok ? r2.data.id : '' } })).name).toBe('Short (from the community)')
  })

  it('refuses private, hidden, unknown and own projects, bad slugs and the project limit', async () => {
    const owner = await makeUser()
    await project(owner.id, { isPublic: false, slug: 'private-abcde' })
    await project(owner.id, { isPublic: true, slug: 'hidden-abcde', hiddenAt: new Date() })
    await project(owner.id, { isPublic: true, slug: 'open-abcde' })
    const me = await signedIn()
    await project(me.id, { isPublic: true, slug: 'mine-abcde' })

    expect(await copyProject({ slug: 'private-abcde' })).toEqual(NOT_FOUND)
    expect(await copyProject({ slug: 'hidden-abcde' })).toEqual(NOT_FOUND)
    expect(await copyProject({ slug: 'nothing' })).toEqual(NOT_FOUND)
    expect(await copyProject({ slug: 'x'.repeat(81) })).toEqual(NOT_FOUND)
    expect(await copyProject(undefined as never)).toEqual(NOT_FOUND)
    expect(await copyProject({ slug: 'mine-abcde' })).toEqual({ ok: false, error: 'This is already one of your projects.' })

    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX - 1 }, (_, i) => ({ userId: me.id, name: `P${i}` })) })
    expect(await copyProject({ slug: 'open-abcde' })).toEqual({ ok: false, error: `You can have at most ${PROJECTS_MAX} projects.` })
    expect(await db.project.count({ where: { userId: me.id } })).toBe(PROJECTS_MAX)
  })
})

describe('copyProject limits', () => {
  it('finds a slug of 80 characters but not one of 81', async () => {
    const owner = await makeUser({ username: 'krieg_fan' })
    const ok = 'a'.repeat(80)
    await project(owner.id, { name: 'Eighty', isPublic: true, slug: ok })
    await project(owner.id, { name: 'Eighty one', isPublic: true, slug: 'a'.repeat(81) })
    const me = await signedIn()
    expect(await copyProject({ slug: 'a'.repeat(81) })).toEqual(NOT_FOUND)
    expect(await db.project.count({ where: { userId: me.id } })).toBe(0)
    expect(await copyProject({ slug: ok })).toMatchObject({ ok: true })
    expect((await db.project.findMany({ where: { userId: me.id } })).map((p) => p.name)).toEqual(['Eighty (from krieg_fan)'])
  })

  it('serialises concurrent copies at the project limit', async () => {
    const owner = await makeUser()
    await project(owner.id, { isPublic: true, slug: 'race-copy-abcde' })
    const me = await signedIn()
    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX - 1 }, (_, i) => ({ userId: me.id, name: `P${i}` })) })
    const results = await Promise.all(Array.from({ length: 5 }, () => copyProject({ slug: 'race-copy-abcde' })))
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(await db.project.count({ where: { userId: me.id } })).toBe(PROJECTS_MAX)
  })

  it('counts only the caller’s projects against the limit', async () => {
    const owner = await makeUser()
    await project(owner.id, { isPublic: true, slug: 'open-abcde' })
    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX }, (_, i) => ({ userId: owner.id, name: `Other${i}` })) })
    const me = await signedIn()
    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX - 2 }, (_, i) => ({ userId: me.id, name: `P${i}` })) })
    expect(await copyProject({ slug: 'open-abcde' })).toMatchObject({ ok: true })
    expect(await db.project.count({ where: { userId: me.id } })).toBe(PROJECTS_MAX - 1)
    expect(await copyProject({ slug: 'open-abcde' })).toMatchObject({ ok: true })
    expect(await copyProject({ slug: 'open-abcde' })).toEqual({ ok: false, error: `You can have at most ${PROJECTS_MAX} projects.` })
  })
})

describe('reportProject', () => {
  it('reports a public project once per person while the report is open', async () => {
    const owner = await makeUser()
    const p = await project(owner.id, { isPublic: true, slug: 'krieg-abcde' })
    const me = await signedIn()
    expect(await reportProject({ slug: 'krieg-abcde', reason: '  Rude words  ' })).toEqual({ ok: true, data: undefined })
    expect(await reportProject({ slug: 'krieg-abcde', reason: 'Again' })).toEqual({ ok: true, data: undefined })
    expect(await db.report.findMany({ select: { projectId: true, reporterId: true, reason: true, status: true } })).toEqual([
      { projectId: p.id, reporterId: me.id, reason: 'Rude words', status: 'OPEN' },
    ])
    expect(revalidated()).toEqual([['/admin']])

    await db.report.updateMany({ data: { status: 'RESOLVED' } })
    expect(await reportProject({ slug: 'krieg-abcde', reason: 'Back again' })).toEqual({ ok: true, data: undefined })
    expect(await db.report.count()).toBe(2)
  })

  it('refuses an own, private or hidden project, and a short reason', async () => {
    const owner = await makeUser()
    await project(owner.id, { isPublic: false, slug: 'private-abcde' })
    await project(owner.id, { isPublic: true, slug: 'hidden-abcde', hiddenAt: new Date() })
    const me = await signedIn()
    await project(me.id, { isPublic: true, slug: 'mine-abcde' })
    expect(await reportProject({ slug: 'mine-abcde', reason: 'Testing' })).toEqual({ ok: false, error: 'You cannot report your own project.' })
    expect(await reportProject({ slug: 'private-abcde', reason: 'Testing' })).toEqual(NOT_FOUND)
    expect(await reportProject({ slug: 'hidden-abcde', reason: 'Testing' })).toEqual(NOT_FOUND)
    expect(await reportProject({ slug: 'mine-abcde', reason: ' x ' })).toEqual({ ok: false, error: 'Say briefly what is wrong.' })
    expect(await db.report.count()).toBe(0)
  })

  it('serialises concurrent duplicates and the database enforces one open report', async () => {
    const owner = await makeUser()
    const p = await project(owner.id, { isPublic: true, slug: 'race-abcde' })
    const me = await signedIn()
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => reportProject({ slug: 'race-abcde', reason: `Reason ${i}` })))
    expect(results.every((r) => r.ok)).toBe(true)
    expect(await db.report.count({ where: { projectId: p.id, reporterId: me.id, status: 'OPEN' } })).toBe(1)
    await expect(db.report.create({ data: { projectId: p.id, reporterId: me.id, reason: 'Direct duplicate' } })).rejects.toMatchObject({ code: 'P2002' })
  })

  it('caps project and paint reports together', async () => {
    const owner = await makeUser()
    await project(owner.id, { isPublic: true, slug: 'cap-abcde' })
    const me = await signedIn()
    await db.paintReport.createMany({
      data: Array.from({ length: OPEN_REPORTS_MAX }, (_, i) => ({ paintId: `paint-${i}`, reporterId: me.id, issue: 'other', note: 'test' })),
    })
    expect(await reportProject({ slug: 'cap-abcde', reason: 'One too many' })).toEqual({
      ok: false,
      error: `You can have at most ${OPEN_REPORTS_MAX} reports waiting for review.`,
    })
  })
})
