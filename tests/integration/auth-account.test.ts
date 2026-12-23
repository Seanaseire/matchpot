import { Prisma } from '@prisma/client'
import { NextRequest } from 'next/server'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { auth, handlers } from '@/lib/auth'
import { db } from '@/lib/db'
import { signInWithEmail } from '@/server/actions/auth'
import { deleteAccount, setUsername } from '@/server/actions/user'
import { accountSummary } from '@/server/queries/account'

import { resetDatabase } from './db'
import { makeUser, navigation, signedIn, signInAs } from './fixtures'
import { cookieHeader } from './request'

beforeEach(resetDatabase)
afterAll(() => db.$disconnect())

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

describe('the session a browser can read', () => {
  const browserSees = async () => {
    const response = await handlers.GET(new NextRequest('http://localhost:3000/api/auth/session', { headers: { cookie: cookieHeader() } }))
    return (await response.json()) as { expires: string; user: unknown }
  }

  it('has only the account fields, and never the session token or other columns of the rows', async () => {
    const me = await signedIn({ username: 'painter_x', role: 'ADMIN', email: 'x@example.com' })
    await db.user.update({ where: { id: me.id }, data: { name: 'Ex', image: 'https://example.com/x.png' } })
    const body = await browserSees()
    expect(Object.keys(body).sort()).toEqual(['expires', 'user'])
    expect(Number.isNaN(Date.parse(body.expires))).toBe(false)
    expect(body.user).toEqual({ id: me.id, name: 'Ex', email: 'x@example.com', image: 'https://example.com/x.png', username: 'painter_x', role: 'ADMIN' })
    const server = (await auth())!
    expect(Object.keys(server).sort()).toEqual(['expires', 'user'])
    expect(server.user).toEqual(body.user)
  })

  it('has a null username before one is chosen, and the USER role', async () => {
    const me = await signedIn({ username: null, email: 'new@example.com' })
    expect((await browserSees()).user).toEqual({ id: me.id, name: null, email: 'new@example.com', image: null, username: null, role: 'USER' })
  })
})

describe('signInWithEmail', () => {
  it('treats an address of only spaces as missing', async () => {
    await signInAs(null)
    expect(await navigation(() => signInWithEmail(form({ email: '   ' })))).toBe('redirect /login?error=MissingEmail')
    expect(await db.verificationToken.count()).toBe(0)
  })
})

describe('setUsername, exact refusals', () => {
  it('asks for a username when the form has none', async () => {
    await signedIn({ username: null })
    expect(await setUsername(form({}))).toEqual({ ok: false, error: 'Must be at least 3 characters.' })
  })

  it('passes on a known database error that is not a taken name', async () => {
    const me = await signedIn({ username: null })
    // Postgres error 22001, which Prisma reports as the known error P2000 (value too long).
    await db.$executeRawUnsafe(`create function test_refuse() returns trigger language plpgsql as $$ begin
      if new.username = 'refused_name' then raise exception 'too long' using errcode = '22001'; end if; return new; end $$`)
    await db.$executeRawUnsafe('create trigger test_refuse before update on "User" for each row execute function test_refuse()')
    try {
      const error = await setUsername(form({ username: 'refused_name' })).catch((e: unknown) => e)
      expect(error).toBeInstanceOf(Prisma.PrismaClientKnownRequestError)
      expect((error as Prisma.PrismaClientKnownRequestError).code).toBe('P2000')
    } finally {
      await db.$executeRawUnsafe('drop trigger test_refuse on "User"')
      await db.$executeRawUnsafe('drop function test_refuse()')
    }
    expect((await db.user.findUniqueOrThrow({ where: { id: me.id } })).username).toBeNull()
  })
})

describe('deleteAccount, exact refusals', () => {
  it('does not take a missing confirmation as any text', async () => {
    // A value the database accepts, proving a missing field never becomes arbitrary text.
    const me = await signedIn({ username: 'not a username!' })
    expect(await deleteAccount(null, form({}))).toEqual({ ok: false, error: 'Type your username, not a username!, to confirm.' })
    expect(await db.user.count({ where: { id: me.id } })).toBe(1)
  })
})

describe('accountSummary', () => {
  it('counts only its own projects, palettes and collection, and tells Google from other log-ins', async () => {
    const other = await makeUser()
    const mine = await makeUser({ email: 'mine@example.com' })
    for (const [user, n] of [[other, 3], [mine, 1]] as const) {
      const project = await db.project.create({ data: { userId: user.id, name: 'P' } })
      for (let i = 0; i < n; i++) await db.palette.create({ data: { projectId: project.id, name: `pal${i}`, paintIds: ['a', 'b'] } })
      for (let i = 0; i < n + 1; i++) await db.collectionItem.create({ data: { userId: user.id, paintId: `p${i}` } })
    }
    await db.project.create({ data: { userId: mine.id, name: 'Second' } })
    await db.account.create({ data: { userId: other.id, type: 'oauth', provider: 'google', providerAccountId: 'g-other' } })
    await db.account.create({ data: { userId: mine.id, type: 'oauth', provider: 'github', providerAccountId: 'gh-mine' } })

    expect(await accountSummary(mine.id)).toEqual({ email: 'mine@example.com', since: mine.createdAt, google: false, projects: 2, palettes: 1, collection: 2 })

    await db.account.create({ data: { userId: mine.id, type: 'oauth', provider: 'google', providerAccountId: 'g-mine' } })
    expect((await accountSummary(mine.id)).google).toBe(true)
    expect(await accountSummary(other.id)).toMatchObject({ projects: 1, palettes: 3, collection: 4, google: true })
  })
})