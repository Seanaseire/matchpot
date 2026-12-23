import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/lib/db'
import { accountSummary } from '@/server/queries/account'

import { resetDatabase } from './db'
import { makeUser } from './fixtures'

// Records the arguments of the user lookup, and lets it run for real.
const lookups = vi.hoisted(() => [] as unknown[])
vi.mock('@/lib/db', async (importOriginal) => {
  const { db: real } = await importOriginal<typeof import('@/lib/db')>()
  const user = new Proxy(real.user, {
    get: (target, key) =>
      key === 'findUniqueOrThrow'
        ? (args: unknown) => {
            lookups.push(args)
            return target.findUniqueOrThrow(args as never)
          }
        : Reflect.get(target, key),
  })
  return { db: new Proxy(real, { get: (target, key) => (key === 'user' ? user : Reflect.get(target, key)) }) }
})

beforeEach(resetDatabase)
afterAll(() => db.$disconnect())

describe('accountSummary', () => {
  it('reads the provider of each log-in and no more, so tokens are never loaded for the settings page', async () => {
    const me = await makeUser()
    lookups.length = 0
    await accountSummary(me.id)
    expect(lookups).toEqual([{ where: { id: me.id }, select: { email: true, createdAt: true, accounts: { select: { provider: true } } } }])
  })
})
