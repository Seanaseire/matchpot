import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'

import { resetDatabase } from './db'
import { testDatabaseUrl } from './test-database'

// Checks the integration setup itself: the right database, migrated, and emptied between tests.

beforeEach(resetDatabase)
afterAll(() => db.$disconnect())

describe('the integration test database', () => {
  it('is the local test database, not the development one', async () => {
    const [row] = await db.$queryRaw<Array<{ name: string }>>`select current_database() as name`
    expect(row?.name).toBe(testDatabaseUrl().pathname.slice(1))
    expect(row?.name).toContain('test')
  })

  it('has every migration applied', async () => {
    const [row] = await db.$queryRaw<Array<{ pending: bigint }>>`
      select count(*) as pending from _prisma_migrations where finished_at is null`
    expect(Number(row?.pending)).toBe(0)
    // A table from the newest migrations exists.
    await expect(db.paintSubmission.count()).resolves.toBe(0)
  })

  it('starts each test empty', async () => {
    await db.brand.create({ data: { id: 'test-brand', name: 'Test Brand' } })
    expect(await db.brand.count()).toBe(1)
    await resetDatabase()
    expect(await db.brand.count()).toBe(0)
  })
})

describe('testDatabaseUrl', () => {
  const saved = process.env.TEST_DATABASE_URL
  afterAll(() => {
    process.env.TEST_DATABASE_URL = saved
  })

  it('refuses a database that is not local, or not named as a test database', () => {
    process.env.TEST_DATABASE_URL = 'postgresql://u:p@db.example.com:5432/painter_test'
    expect(() => testDatabaseUrl()).toThrow(/Refusing .* "db.example.com"/)
    process.env.TEST_DATABASE_URL = 'postgresql://u:p@localhost:5434/painter'
    expect(() => testDatabaseUrl()).toThrow(/Refusing .* database "painter"/)
    process.env.TEST_DATABASE_URL = 'postgresql://u:p@127.0.0.1:5434/painter_test'
    expect(testDatabaseUrl().pathname).toBe('/painter_test')
  })
})
