import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'
import { OPEN_REPORTS_MAX } from '@/lib/report-limits'
import { PENDING_MAX } from '@/lib/submissions'
import { reportPaint } from '@/server/actions/paint-report'
import { submitPaint, withdrawSubmission } from '@/server/actions/submissions'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue, signedIn, signInAs } from './fixtures'
import { revalidated } from './request'

const RED = 'citadel-mephiston-red'

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

describe('reportPaint', () => {
  it('needs a full account', async () => {
    const refused = { ok: false, error: 'You need to be logged in with a username to report a colour.' }
    await signInAs(null)
    expect(await reportPaint({ paintId: RED, issue: 'too-dark' })).toEqual(refused)
    await signedIn({ username: null })
    expect(await reportPaint({ paintId: RED, issue: 'too-dark' })).toEqual(refused)
    expect(await db.paintReport.count()).toBe(0)
  })

  it('records one open report per person per paint', async () => {
    const me = await signedIn()
    expect(await reportPaint({ paintId: RED, issue: 'too-dark', suggestedHex: 'b01c20', note: '  in daylight ' })).toEqual({ ok: true, data: undefined })
    expect(await db.paintReport.findMany({ select: { paintId: true, reporterId: true, issue: true, suggestedHex: true, note: true, status: true } })).toEqual([
      { paintId: RED, reporterId: me.id, issue: 'too-dark', suggestedHex: '#B01C20', note: 'in daylight', status: 'OPEN' },
    ])
    expect(revalidated()).toEqual([['/admin', 'layout']])
    await expect(db.paintReport.create({ data: { paintId: RED, reporterId: me.id, issue: 'too-light' } })).rejects.toMatchObject({ code: 'P2002' })
    expect(await reportPaint({ paintId: RED, issue: 'too-light' })).toEqual({ ok: false, error: 'You have already reported this colour. A moderator will look at it.' })

    // Someone else can report it too, and a resolved report allows a new one.
    await signedIn()
    expect(await reportPaint({ paintId: RED, issue: 'wrong-colour' })).toMatchObject({ ok: true })
    await db.paintReport.updateMany({ data: { status: 'RESOLVED' } })
    await signInAs(me)
    expect(await reportPaint({ paintId: RED, issue: 'too-light' })).toMatchObject({ ok: true })
    expect(await db.paintReport.count()).toBe(3)
  })

  it('caps paint and project reports together', async () => {
    const owner = await makeUser()
    const me = await signedIn()
    const projects = Array.from({ length: OPEN_REPORTS_MAX }, (_, i) => ({ id: `project-${i}`, userId: owner.id, name: `Project ${i}` }))
    await db.project.createMany({ data: projects })
    await db.report.createMany({ data: projects.map((project, i) => ({ projectId: project.id, reporterId: me.id, reason: `Reason ${i}` })) })
    expect(await reportPaint({ paintId: RED, issue: 'too-dark' })).toEqual({
      ok: false,
      error: `You can have at most ${OPEN_REPORTS_MAX} reports waiting for review.`,
    })
  })

  it('refuses bad input and paints not in the catalogue', async () => {
    await signedIn()
    expect(await reportPaint({ paintId: RED, issue: 'ugly' as never })).toEqual({ ok: false, error: 'Choose what looks wrong.' })
    expect(await reportPaint({ paintId: RED, issue: 'other', note: 'no' })).toEqual({ ok: false, error: 'Say briefly what looks wrong.' })
    expect(await reportPaint({ paintId: 'no-such-paint', issue: 'too-dark' })).toEqual({ ok: false, error: 'That paint is not in the catalogue.' })
    expect(await db.paintReport.count()).toBe(0)
  })
})

const values = { brandId: 'citadel', name: 'Kantor Blue', code: '', range: 'Base', hex: '#02134E', type: null, finish: null, note: '' }

describe('submitPaint', () => {
  it('needs a full account', async () => {
    const refused = { ok: false, error: 'You need to be logged in with a username to do that.' }
    await signInAs(null)
    expect(await submitPaint(values)).toEqual(refused)
    await signedIn({ username: null })
    expect(await submitPaint(values)).toEqual(refused)
    expect(await db.paintSubmission.count()).toBe(0)
  })

  it('saves a submission for review, for an existing brand or a new one', async () => {
    const me = await signedIn()
    const r = await submitPaint({ ...values, name: ' Kantor  Blue ', note: 'From the website' })
    const saved = await db.paintSubmission.findFirstOrThrow({ where: { userId: me.id } })
    expect(r).toEqual({ ok: true, data: { id: saved.id } })
    expect(saved).toMatchObject({ brandId: 'citadel', newBrand: null, name: 'Kantor Blue', range: 'Base', hex: '#02134E', note: 'From the website', status: 'PENDING' })
    expect(revalidated()).toEqual([['/submissions'], ['/admin', 'layout']])

    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Kimera Kolors', name: 'Phthalo Blue' })).toMatchObject({ ok: true })
    expect(await db.paintSubmission.findFirstOrThrow({ where: { name: 'Phthalo Blue' } })).toMatchObject({ brandId: null, newBrand: 'Kimera Kolors' })
  })

  it('treats a new brand that is already listed as that brand', async () => {
    await signedIn()
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Mephiston', name: 'Mephiston Red' })).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'GW', name: 'Mephiston Red' })).toEqual({
      ok: false,
      error: 'Citadel Mephiston Red is already in the catalogue.',
      existing: { id: RED, name: 'Mephiston Red' },
    })
  })

  it('refuses a paint in the catalogue (by name or code), a pending repeat, and the pending limit', async () => {
    const me = await signedIn()
    expect(await submitPaint({ ...values, name: 'mephiston-red' })).toMatchObject({ ok: false, existing: { id: RED } })
    expect(await submitPaint({ ...values, brandId: 'vallejo', name: 'New name', code: '70957' })).toMatchObject({ ok: false, existing: { id: 'vallejo-70-957' } })
    expect(await submitPaint({ ...values, brandId: 'nobody' })).toEqual({ ok: false, error: 'Choose a brand from the list.' })
    expect(await submitPaint({ ...values, hex: 'blue' })).toEqual({ ok: false, error: 'Enter the colour as a hex value, for example #960C09.' })

    expect(await submitPaint(values)).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, name: 'KANTOR BLUE' })).toEqual({ ok: false, error: 'You have already submitted this paint. It is waiting for review.' })
    await submitPaint({ ...values, brandId: '', newBrand: 'Kimera', name: 'Blue' })
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'kimera', name: 'blue' })).toEqual({ ok: false, error: 'You have already submitted this paint. It is waiting for review.' })

    await db.paintSubmission.createMany({ data: Array.from({ length: PENDING_MAX - 2 }, (_, i) => ({ userId: me.id, brandId: 'citadel', name: `P${i}`, hex: '#000000' })) })
    expect(await submitPaint({ ...values, name: 'One more' })).toEqual({ ok: false, error: `You have ${PENDING_MAX} submissions waiting for review. Please wait for some to be reviewed.` })
  })
})

describe('withdrawSubmission', () => {
  it('withdraws only the caller’s own pending submission', async () => {
    const other = await makeUser()
    const theirs = await db.paintSubmission.create({ data: { userId: other.id, brandId: 'citadel', name: 'Theirs', hex: '#000000' } })
    const me = await signedIn()
    const mine = await db.paintSubmission.create({ data: { userId: me.id, brandId: 'citadel', name: 'Mine', hex: '#000000' } })
    const reviewed = await db.paintSubmission.create({ data: { userId: me.id, brandId: 'citadel', name: 'Done', hex: '#000000', status: 'APPROVED' } })

    expect(await withdrawSubmission({ id: theirs.id })).toEqual({ ok: false, error: 'That submission could not be found, or has already been reviewed.' })
    expect(await withdrawSubmission({ id: reviewed.id })).toEqual({ ok: false, error: 'That submission could not be found, or has already been reviewed.' })
    expect(await withdrawSubmission({ id: 'x'.repeat(41) })).toEqual({ ok: false, error: 'That submission could not be found.' })
    expect(await withdrawSubmission(undefined as never)).toEqual({ ok: false, error: 'That submission could not be found.' })
    expect(await withdrawSubmission({ id: mine.id })).toEqual({ ok: true, data: undefined })
    expect(revalidated()).toEqual([['/submissions'], ['/admin', 'layout']])
    expect((await db.paintSubmission.findMany({ orderBy: { name: 'asc' }, select: { name: true } })).map((s) => s.name)).toEqual(['Done', 'Theirs'])

    await signInAs(null)
    expect(await withdrawSubmission({ id: theirs.id })).toEqual({ ok: false, error: 'You need to be logged in with a username to do that.' })
  })
})
describe('submitPaint, scope of the checks', () => {
  it('serialises concurrent submissions at the pending limit', async () => {
    const me = await signedIn()
    await db.paintSubmission.createMany({
      data: Array.from({ length: PENDING_MAX - 1 }, (_, i) => ({ userId: me.id, brandId: 'citadel', name: `Existing ${i}`, hex: '#000000' })),
    })
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => submitPaint({ ...values, name: `Concurrent ${i}` })))
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(await db.paintSubmission.count({ where: { userId: me.id, status: 'PENDING' } })).toBe(PENDING_MAX)
  })

  it('counts only the caller’s own pending submissions towards the limit', async () => {
    const other = await makeUser()
    await db.paintSubmission.createMany({ data: Array.from({ length: PENDING_MAX }, (_, i) => ({ userId: other.id, brandId: 'citadel', name: `O${i}`, hex: '#000000' })) })
    const me = await signedIn()
    await db.paintSubmission.createMany({ data: Array.from({ length: PENDING_MAX }, (_, i) => ({ userId: me.id, brandId: 'citadel', name: `R${i}`, hex: '#000000', status: 'REJECTED' as const })) })
    expect(await submitPaint(values)).toMatchObject({ ok: true })
  })

  it('a pending submission of the same name under another brand, another name or another user is not a repeat', async () => {
    const other = await makeUser()
    await db.paintSubmission.create({ data: { userId: other.id, brandId: 'citadel', name: 'Kantor Blue', hex: '#000000' } })
    await db.paintSubmission.create({ data: { userId: other.id, newBrand: 'Kimera', name: 'Kantor Blue', hex: '#000000' } })
    await signedIn()
    expect(await submitPaint(values)).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, brandId: 'vallejo' })).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, name: 'Other Blue' })).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Kimera' })).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Other Brand' })).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Kimera', name: 'Other Blue' })).toMatchObject({ ok: true })
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Kimera' })).toEqual({ ok: false, error: 'You have already submitted this paint. It is waiting for review.' })
  })

  it('does not match a new brand against the catalogue', async () => {
    await signedIn()
    expect(await submitPaint({ ...values, brandId: '', newBrand: 'Kimera', name: 'Mephiston Red' })).toMatchObject({ ok: true })
  })
})

describe('withdrawSubmission, id length', () => {
  it('accepts an id of exactly 40 characters', async () => {
    await signedIn()
    expect(await withdrawSubmission({ id: 'x'.repeat(40) })).toEqual({ ok: false, error: 'That submission could not be found, or has already been reviewed.' })
  })
})
