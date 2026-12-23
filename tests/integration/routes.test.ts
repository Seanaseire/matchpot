import { NextRequest } from 'next/server'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { GET as authGet, POST as authPost } from '@/app/api/auth/[...nextauth]/route'
import { GET as adminExport } from '@/app/api/admin/users/[id]/export/route'
import { GET as collectionCsv } from '@/app/api/collection/route'
import { GET as nearest } from '@/app/api/palette/nearest/route'
import { GET as palette } from '@/app/api/palette/route'
import { GET as searchRoute } from '@/app/api/search/route'
import { db } from '@/lib/db'
import { parsePaintList } from '@/lib/paint-list'
import { RATE_LIMITS } from '@/server/rate-limit'

import { resetDatabase } from './db'
import { cookieHeader } from './request'
import { makeUser, seedCatalogue, signedIn, signInAs } from './fixtures'

const RED = 'citadel-mephiston-red'
const url = (path: string) => new NextRequest(`http://localhost:3000${path}`, { headers: { cookie: cookieHeader() } })

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

describe('GET /api/search', () => {
  it('suggests paints by name, with the fields the search box shows', async () => {
    const body = await (await searchRoute(url('/api/search?q=mephiston'))).json()
    expect(body).toEqual({
      results: [{ kind: 'paint', id: RED, name: 'Mephiston Red', code: null, brand: 'Citadel', range: 'Base', hex: '#9A1115', type: 'paint', finish: 'matt' }],
    })
  })

  it('puts the brand the query names first when asked, and leaves brands out otherwise', async () => {
    const count = await db.paint.count({ where: { brandId: 'citadel' } })
    const brand = { kind: 'brand', id: 'citadel', name: 'Citadel', count }
    const asked = await (await searchRoute(url('/api/search?q=gw&brands=1'))).json()
    expect(asked.results[0]).toEqual(brand)
    expect(asked.results.slice(1).every((r: { kind: string }) => r.kind === 'paint')).toBe(true)
    expect(asked.results.length).toBeLessThanOrEqual(8)
    expect((await (await searchRoute(url('/api/search?q=citadel'))).json()).results.some((r: { kind: string }) => r.kind === 'brand')).toBe(false)
    expect((await (await searchRoute(url('/api/search?q=%239a1115&brands=1'))).json()).results[0]).toEqual({ kind: 'colour', hex: '#9A1115' })
    expect((await (await searchRoute(url('/api/search?q=mephiston&brands=1'))).json()).results.map((r: { kind: string }) => r.kind)).toEqual(['paint'])
  })

  it('gives the colour itself first for a hex, and nothing for an empty or missing query', async () => {
    const body = await (await searchRoute(url('/api/search?q=%239a1115'))).json()
    expect(body.results[0]).toEqual({ kind: 'colour', hex: '#9A1115' })
    expect(body.results[1]).toMatchObject({ kind: 'paint', id: RED })
    expect(await (await searchRoute(url('/api/search?q='))).json()).toEqual({ results: [] })
    expect(await (await searchRoute(url('/api/search'))).json()).toEqual({ results: [] })
  })

  it('rate-limits repeated origin requests with a non-cacheable 429', async () => {
    for (let i = 0; i < RATE_LIMITS.searchIp.limit; i++) expect((await searchRoute(url(`/api/search?q=q${i}`))).status).toBe(200)
    const response = await searchRoute(url('/api/search?q=one-too-many'))
    expect(response.status).toBe(429)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0)
  }, 30_000)

  it('reads only the first 100 characters of a long query', async () => {
    const body = await (await searchRoute(url(`/api/search?q=mephiston${'x'.repeat(200)}`))).json()
    expect(body).toEqual({ results: [] })
  })
})

describe('GET /api/palette', () => {
  it('builds a palette from the query, keeping locked colours', async () => {
    const body = await (await palette(url(`/api/palette?p=${RED},citadel-caliban-green,citadel-macragge-blue&lock=0&h=triadic&gen=4`))).json()
    expect(body.palette.slots).toHaveLength(3)
    expect(body.palette.slots[0]).toMatchObject({ id: RED, locked: true })
    expect(body.palette.made).toBe('triadic')
  })

  it('uses only the caller’s paints with own=1, and returns null when they are too few', async () => {
    const me = await signedIn()
    await db.collectionItem.createMany({ data: [RED, 'citadel-caliban-green', 'citadel-macragge-blue'].map((paintId) => ({ userId: me.id, paintId })) })
    const mine = await (await palette(url('/api/palette?own=1&n=3&gen=1'))).json()
    expect(mine.palette.slots.map((s: { id: string }) => s.id).sort()).toEqual([RED, 'citadel-caliban-green', 'citadel-macragge-blue'].sort())
    expect(await (await palette(url('/api/palette?own=1&n=5&gen=1'))).json()).toEqual({ palette: null })

    // Signed out, own=1 has no collection to use, so every paint counts.
    await signInAs(null)
    expect((await (await palette(url('/api/palette?own=1&n=5&gen=1'))).json()).palette.slots).toHaveLength(5)
  })
})

describe('GET /api/palette/nearest', () => {
  it('lists the nearest paints, leaving out the rest of the palette', async () => {
    const body = await (await nearest(url(`/api/palette/nearest?id=${RED}&exclude=vallejo-70-957`))).json()
    expect(body.nearest.map((n: { id: string }) => n.id)).not.toContain('vallejo-70-957')
    const all = await (await nearest(url(`/api/palette/nearest?id=${RED}`))).json()
    expect(all.nearest[0]).toMatchObject({ id: 'vallejo-70-957', locked: false })
  })

  it('applies the brand choices and the caller’s collection', async () => {
    expect(await (await nearest(url(`/api/palette/nearest?id=${RED}&xb=vallejo`))).json()).toEqual({ nearest: [] })
    expect((await (await nearest(url(`/api/palette/nearest?id=${RED}&b=vallejo`))).json()).nearest).toHaveLength(1)
    const me = await signedIn()
    expect(await (await nearest(url(`/api/palette/nearest?id=${RED}&own=1`))).json()).toEqual({ nearest: [] })
    await db.collectionItem.create({ data: { userId: me.id, paintId: 'vallejo-70-957' } })
    expect((await (await nearest(url(`/api/palette/nearest?id=${RED}&own=1`))).json()).nearest.map((n: { id: string }) => n.id)).toEqual(['vallejo-70-957'])
  })

  it('answers 404 for an unknown or missing paint', async () => {
    const unknown = await nearest(url('/api/palette/nearest?id=no-such-paint'))
    expect([unknown.status, await unknown.json()]).toEqual([404, { nearest: [] }])
    expect((await nearest(url('/api/palette/nearest'))).status).toBe(404)
  })
})

describe('GET /api/collection', () => {
  it('downloads the caller’s collection as CSV in the import format', async () => {
    const me = await signedIn()
    await db.collectionItem.createMany({ data: ['vallejo-70-957', RED].map((paintId) => ({ userId: me.id, paintId })) })
    await db.collectionItem.create({ data: { userId: (await makeUser()).id, paintId: 'citadel-nuln-oil' } })
    const res = await collectionCsv()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="matchpot-collection.csv"')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    // The file starts with a UTF-8 byte order mark, for spreadsheets (text() would drop it).
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)
    expect(text).toBe('\uFEFFbrand,name,code,range\r\nCitadel,Mephiston Red,,Base\r\nVallejo,Flat Red,70.957,Model Color\r\n')
    expect(parsePaintList(text)).toMatchObject({ ok: true, rows: [{ name: 'Mephiston Red' }, { name: 'Flat Red' }] })
  })

  it('refuses a visitor and an account without a username', async () => {
    await signInAs(null)
    const res = await collectionCsv()
    expect([res.status, await res.text()]).toEqual([401, 'Log in to download your collection.'])
    await signedIn({ username: null })
    expect((await collectionCsv()).status).toBe(401)
  })
})

describe('/api/auth (Auth.js)', () => {
  it('answers the session endpoint for a visitor and a signed-in user', async () => {
    expect(await (await authGet(url('/api/auth/session'))).json()).toBeNull()
    const me = await signedIn({ username: 'painter_one' })
    expect((await (await authGet(url('/api/auth/session'))).json()).user).toMatchObject({ id: me.id, username: 'painter_one', role: 'USER' })
  })

  it('lists the email provider, and refuses a sign-out without the CSRF token', async () => {
    expect(Object.keys(await (await authGet(url('/api/auth/providers'))).json())).toEqual(['resend'])
    const res = await authPost(new NextRequest('http://localhost:3000/api/auth/signout', { method: 'POST', body: new URLSearchParams({}), headers: { 'content-type': 'application/x-www-form-urlencoded' } }))
    expect(res.headers.get('location')).toBe('http://localhost:3000/login?error=MissingCSRF')
  })
})

describe('GET /api/admin/users/<id>/export', () => {
  const call = (id: string) => adminExport(url(`/api/admin/users/${id}/export`), { params: Promise.resolve({ id }) })

  it('gives an admin everything held about an account, without credentials, and nobody else’s', async () => {
    await signedIn({ role: 'ADMIN' })
    const target = await makeUser({ username: 'data_subject' })
    const other = await makeUser()
    const project = await db.project.create({ data: { userId: target.id, name: 'Cadians', palettes: { create: { name: 'Armour', paintIds: [RED, 'citadel-caliban-green'] } } } })
    await db.project.create({ data: { userId: other.id, name: 'Not theirs' } })
    await db.collectionItem.create({ data: { userId: target.id, paintId: RED } })
    await db.paintSubmission.create({ data: { userId: target.id, brandId: 'citadel', name: 'Kantor Blue', hex: '#02134E' } })
    await db.paintReport.create({ data: { paintId: RED, reporterId: target.id, issue: 'too-dark' } })
    await db.report.create({ data: { projectId: project.id, reporterId: target.id, reason: 'Odd' } })
    await db.account.create({ data: { userId: target.id, type: 'oauth', provider: 'google', providerAccountId: 'g-1', access_token: 'SECRET-ACCESS', refresh_token: 'SECRET-REFRESH' } })
    await db.session.create({ data: { sessionToken: 'SECRET-SESSION', userId: target.id, expires: new Date(Date.now() + 60_000) } })

    const res = await call(target.id)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="matchpot-data-data_subject.json"')
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    const text = await res.text()
    expect(text).not.toMatch(/SECRET/)
    const data = JSON.parse(text)
    expect(data.profile).toMatchObject({ id: target.id, email: target.email, username: 'data_subject', role: 'USER', disabledAt: null })
    expect(data.signInMethods).toEqual([{ type: 'oauth', provider: 'google', providerAccountId: 'g-1', scope: null }])
    expect(data.sessionExpiries).toHaveLength(1)
    expect(data.projects.map((p: { name: string }) => p.name)).toEqual(['Cadians'])
    expect(data.projects[0].palettes[0]).toMatchObject({ name: 'Armour', paintIds: [RED, 'citadel-caliban-green'] })
    expect(data.collection).toMatchObject([{ paintId: RED }])
    expect(data.reportsOnProjects).toMatchObject([{ reason: 'Odd' }])
    expect(data.reportsOnPaintColours).toMatchObject([{ paintId: RED, issue: 'too-dark' }])
    expect(data.paintSubmissions).toMatchObject([{ name: 'Kantor Blue' }])
    expect(data.submissionsReviewed).toEqual([])
    expect(typeof data.exportedAt).toBe('string')
  })

  it('uses the id in the file name when there is no username, and says not found for unknown or overlong ids', async () => {
    await signedIn({ role: 'ADMIN' })
    const fresh = await makeUser({ username: null })
    expect((await call(fresh.id)).headers.get('content-disposition')).toBe(`attachment; filename="matchpot-data-${fresh.id}.json"`)
    expect([(await call('gone')).status, (await call('x'.repeat(41))).status]).toEqual([404, 404])
  })

  it('says not found to a visitor, a new account and a normal user', async () => {
    const target = await makeUser()
    await signInAs(null)
    expect((await call(target.id)).status).toBe(404)
    await signedIn({ username: null })
    expect((await call(target.id)).status).toBe(404)
    await signedIn()
    const res = await call(target.id)
    expect([res.status, await res.text()]).toEqual([404, 'Not found'])
  })
})
