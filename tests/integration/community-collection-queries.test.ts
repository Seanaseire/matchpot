import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'
import { listCollection } from '@/server/queries/collection'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue } from './fixtures'

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

describe('listCollection', () => {
  it('sorts by brand, then name, not by paint id or the order paints were added', async () => {
    // Ids sort p1 < p2 < p3, which is the reverse of the order wanted.
    await resetDatabase()
    await seedCatalogue([
      { id: 'p1', brandId: 'vallejo', name: 'Alpha', hex: '#112233' },
      { id: 'p2', brandId: 'citadel', name: 'Zulu', hex: '#445566' },
      { id: 'p3', brandId: 'citadel', name: 'Beta', hex: '#778899' },
    ])
    const me = await makeUser()
    const other = await makeUser()
    await db.collectionItem.createMany({ data: ['p1', 'p2', 'p3', 'retired-paint'].map((paintId) => ({ userId: me.id, paintId })) })
    await db.collectionItem.create({ data: { userId: other.id, paintId: 'p1' } })

    const collection = await listCollection(me.id)
    expect(collection).toEqual({
      paints: [
        { id: 'p3', name: 'Beta', brandName: 'Citadel', range: null, code: null, hex: '#778899', type: null, finish: null },
        { id: 'p2', name: 'Zulu', brandName: 'Citadel', range: null, code: null, hex: '#445566', type: null, finish: null },
        { id: 'p1', name: 'Alpha', brandName: 'Vallejo', range: null, code: null, hex: '#112233', type: null, finish: null },
      ],
      missing: 1,
    })
  })
})