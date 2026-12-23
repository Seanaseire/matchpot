import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/lib/db'
import { addPaintsToCollection, addToCollection, checkPaintList, removeFromCollection } from '@/server/actions/collection'
import { RATE_LIMITS } from '@/server/rate-limit'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue, signedIn, signInAs } from './fixtures'
import { revalidated } from './request'

const NOT_LOGGED_IN = { ok: false, error: 'You need to be logged in with a username to do that.' }
const OK = { ok: true, data: undefined }
const RED = 'citadel-mephiston-red'
const BLUE = 'citadel-macragge-blue'
/** The limit in src/server/actions/collection.ts. */
const COLLECTION_MAX = 3000

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterEach(() => vi.restoreAllMocks())
afterAll(() => db.$disconnect())

const owned = (userId: string) => db.collectionItem.findMany({ where: { userId }, orderBy: { paintId: 'asc' }, select: { paintId: true } }).then((r) => r.map((x) => x.paintId))

/** Fills a collection up to `count` with paint ids (they need not be in the catalogue). */
const fill = (userId: string, count: number) => db.collectionItem.createMany({ data: Array.from({ length: count }, (_, i) => ({ userId, paintId: `filler-${i}` })) })

describe('without a full account', () => {
  const calls: Array<[string, () => Promise<unknown>]> = [
    ['addToCollection', () => addToCollection(RED)],
    ['removeFromCollection', () => removeFromCollection(RED)],
    ['checkPaintList', () => checkPaintList('brand,name\nCitadel,Mephiston Red')],
    ['addPaintsToCollection', () => addPaintsToCollection([RED])],
  ]
  it.each(calls)('%s refuses a visitor and a new account', async (_name, call) => {
    await signInAs(null)
    expect(await call()).toEqual(NOT_LOGGED_IN)
    await signedIn({ username: null })
    expect(await call()).toEqual(NOT_LOGGED_IN)
    expect(await db.collectionItem.count()).toBe(0)
    expect(revalidated()).toEqual([])
  })
})

describe('addToCollection and removeFromCollection', () => {
  it('add and remove a paint in the caller’s collection only', async () => {
    const me = await signedIn()
    const other = await makeUser()
    await db.collectionItem.create({ data: { userId: other.id, paintId: RED } })

    expect(await addToCollection(RED)).toEqual(OK)
    expect(await addToCollection(RED)).toEqual(OK) // already there: not an error
    expect(await owned(me.id)).toEqual([RED])
    expect(revalidated()).toEqual([['/collection'], [`/paints/${RED}`], ['/collection'], [`/paints/${RED}`]])

    expect(await removeFromCollection(RED)).toEqual(OK)
    expect(revalidated().slice(4)).toEqual([['/collection'], [`/paints/${RED}`]])
    expect(await owned(me.id)).toEqual([])
    expect(await owned(other.id)).toEqual([RED])
    expect(await removeFromCollection(RED)).toEqual(OK) // not there: not an error
  })

  it('refuse a malformed id, a paint not in the catalogue and a full collection', async () => {
    const me = await signedIn()
    expect(await addToCollection('Not An Id')).toEqual({ ok: false, error: 'Unknown paint.' })
    expect(await removeFromCollection('Not An Id')).toEqual({ ok: false, error: 'Unknown paint.' })
    expect(await addToCollection('no-such-paint')).toEqual({ ok: false, error: 'That paint is not in the catalogue.' })
    await fill(me.id, COLLECTION_MAX)
    expect(await addToCollection(RED)).toEqual({ ok: false, error: `A collection can hold at most ${COLLECTION_MAX} paints.` })
    expect(await db.collectionItem.count({ where: { userId: me.id, paintId: RED } })).toBe(0)
  })

  it('serialises concurrent additions at the collection limit', async () => {
    const me = await signedIn()
    await fill(me.id, COLLECTION_MAX - 1)
    const results = await Promise.all([addToCollection(RED), addToCollection(BLUE)])
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(await db.collectionItem.count({ where: { userId: me.id } })).toBe(COLLECTION_MAX)
  })

  it('counts only the caller’s own paints against the limit', async () => {
    const me = await signedIn()
    await fill((await makeUser()).id, COLLECTION_MAX)
    expect(await addToCollection(RED)).toEqual(OK)
    expect(await owned(me.id)).toEqual([RED])
  })
})

describe('checkPaintList', () => {
  it('matches each line and changes nothing', async () => {
    await signedIn()
    const r = await checkPaintList(
      [
        'brand,name,code,range',
        'Citadel,Mephiston Red,,',
        'Vallejo,Wrong name,70.957,',
        'Citadel,Macrage Blue,,',
        'Citadel,Purple Unicorn,,',
        'Nobody,Red,,',
      ].join('\n'),
    )
    expect(r.ok).toBe(true)
    const lines = r.ok ? r.data : []
    expect(lines.map((l) => [l.line, l.text, l.status, 'paint' in l ? l.paint.id : null])).toEqual([
      [2, 'Citadel Mephiston Red', 'found', RED],
      [3, 'Vallejo Wrong name 70.957', 'found', 'vallejo-70-957'],
      [4, 'Citadel Macrage Blue', 'suggested', BLUE],
      [5, 'Citadel Purple Unicorn', 'not-found', null],
      [6, 'Nobody Red', 'not-found', null],
    ])
    expect(lines[0]).toMatchObject({ status: 'found' })
    expect('paint' in lines[0]! && lines[0].paint).toEqual({ id: RED, name: 'Mephiston Red', brandName: 'Citadel', range: 'Base', code: null, hex: '#9A1115', type: 'paint', finish: 'matt' })
    expect(lines[2]).toMatchObject({ likely: true })
    expect(lines[4]).toMatchObject({ reason: 'Matchpot does not have the brand "Nobody".' })
    expect(await db.collectionItem.count()).toBe(0)
  })

  it('says how many other paints a guess chose between', async () => {
    await resetDatabase()
    await seedCatalogue([
      { id: 'citadel-red-base', brandId: 'citadel', name: 'Red', hex: '#AA0000', range: 'Base' },
      { id: 'citadel-red-air', brandId: 'citadel', name: 'Red', hex: '#AA0000', range: 'Air' },
    ])
    await signedIn()
    const r = await checkPaintList('brand,name\nCitadel,Red')
    expect(r).toEqual({ ok: true, data: [expect.objectContaining({ status: 'guessed', others: 1, paint: expect.objectContaining({ id: 'citadel-red-base' }) })] })
  })

  it('rate-limits repeated previews before they can consume more matching work', async () => {
    await signedIn()
    const text = 'brand,name\nCitadel,Mephiston Red'
    for (let i = 0; i < RATE_LIMITS.importAccount.limit; i++) expect((await checkPaintList(text)).ok).toBe(true)
    expect(await checkPaintList(text)).toMatchObject({ ok: false, error: expect.stringContaining('Too many requests') })
  })

  it('refuses something that is not a list', async () => {
    await signedIn()
    expect(await checkPaintList(42 as never)).toEqual({ ok: false, error: 'That list could not be read.' })
    expect(await checkPaintList('')).toMatchObject({ ok: false })
  })
})

describe('addPaintsToCollection', () => {
  it('adds the new paints, skipping repeats, owned paints and unknown ids', async () => {
    const me = await signedIn()
    await db.collectionItem.create({ data: { userId: me.id, paintId: RED } })
    expect(await addPaintsToCollection([RED, BLUE, BLUE, 'no-such-paint'])).toEqual({ ok: true, data: { added: 1 } })
    expect(await owned(me.id)).toEqual([BLUE, RED])
    expect(revalidated()).toEqual([['/collection']])
  })

  it('refuses an empty or malformed list, and more than the collection can hold', async () => {
    const me = await signedIn()
    expect(await addPaintsToCollection([])).toEqual({ ok: false, error: 'That list could not be added.' })
    expect(await addPaintsToCollection(['Bad Id'])).toEqual({ ok: false, error: 'That list could not be added.' })
    await fill(me.id, COLLECTION_MAX - 1)
    expect(await addPaintsToCollection([RED, BLUE])).toEqual({ ok: false, error: `A collection can hold at most ${COLLECTION_MAX} paints. There is room for 1 more.` })
    expect(await addPaintsToCollection([RED])).toEqual({ ok: true, data: { added: 1 } })
    expect(await addPaintsToCollection([BLUE])).toEqual({ ok: false, error: `A collection can hold at most ${COLLECTION_MAX} paints. There is room for 0 more.` })
  })
})

describe('addPaintsToCollection and other people’s collections', () => {
  it('adds a paint someone else owns, and counts only the caller’s paints', async () => {
    const me = await signedIn()
    const other = await makeUser()
    await db.collectionItem.create({ data: { userId: other.id, paintId: BLUE } })
    expect(await addPaintsToCollection([BLUE])).toEqual({ ok: true, data: { added: 1 } })
    expect(await owned(me.id)).toEqual([BLUE])
    expect(await owned(other.id)).toEqual([BLUE])
  })

  it('does not count paints that are already owned against the limit', async () => {
    const me = await signedIn()
    await fill(me.id, COLLECTION_MAX - 1)
    await db.collectionItem.create({ data: { userId: me.id, paintId: RED } })
    expect(await addPaintsToCollection([RED])).toEqual({ ok: true, data: { added: 0 } })
    expect(await db.collectionItem.count({ where: { userId: me.id } })).toBe(COLLECTION_MAX)
  })

  it('skips a paint added by another request in between, instead of failing', async () => {
    const me = await signedIn()
    await db.collectionItem.create({ data: { userId: me.id, paintId: RED } })
    // This request read the collection before the other one added RED.
    // (Prisma's model methods cannot be spied on and restored, so swap this one by hand.)
    const model = db.collectionItem as unknown as { findMany: unknown }
    const original = model.findMany
    model.findMany = vi.fn().mockResolvedValueOnce([])
    try {
      expect(await addPaintsToCollection([RED, BLUE])).toEqual({ ok: true, data: { added: 1 } })
    } finally {
      model.findMany = original
    }
    expect(await owned(me.id)).toEqual([BLUE, RED])
  })
})
