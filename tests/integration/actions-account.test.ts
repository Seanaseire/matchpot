import { NextRequest } from 'next/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { auth, handlers } from '@/lib/auth'
import { getOptionalAccount, getSession, requireAccount, requireAdmin, requireSession } from '@/lib/auth-helpers'
import { db } from '@/lib/db'
import { signInWithEmail, signInWithGoogle, signOutAction } from '@/server/actions/auth'
import { deleteAccount, setUsername, setUsernameAction } from '@/server/actions/user'

import { resetDatabase } from './db'
import { makeUser, navigation, SESSION_COOKIE, signedIn, signInAs } from './fixtures'
import { request, revalidated } from './request'

beforeEach(resetDatabase)
afterAll(() => db.$disconnect())

const form = (fields: Record<string, string>) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.set(k, v)
  return f
}

async function makeDevLoginUrl(email: string): Promise<URL> {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  try {
    expect(await navigation(() => signInWithEmail(form({ email })))).toBe('redirect /login/check-email')
    const output = log.mock.calls.flat().map(String).join('\n')
    const url = output.match(/https?:\/\/\S+/)?.[0]
    if (!url) throw new Error('The development login URL was not printed to the server console.')
    return new URL(url)
  } finally {
    log.mockRestore()
  }
}

describe('the session (Auth.js, database sessions)', () => {
  it('has the id, username and role from the User row, read on every request', async () => {
    const me = await signedIn({ username: 'painter_one' })
    expect((await auth())?.user).toMatchObject({ id: me.id, username: 'painter_one', role: 'USER', email: me.email })
    await db.user.update({ where: { id: me.id }, data: { role: 'ADMIN' } })
    expect((await auth())?.user.role).toBe('ADMIN')
  })

  it('is null without a cookie, with an unknown token and with an expired session', async () => {
    await signInAs(null)
    expect(await auth()).toBeNull()
    request.cookies.set(SESSION_COOKIE, 'not-a-real-token')
    expect(await auth()).toBeNull()
    const me = await makeUser()
    await db.session.create({ data: { sessionToken: 'old', userId: me.id, expires: new Date(Date.now() - 1000) } })
    request.cookies.set(SESSION_COOKIE, 'old')
    expect(await auth()).toBeNull()
  })
})

describe('auth helpers', () => {
  it('getSession and getOptionalAccount read the session without redirecting', async () => {
    await signInAs(null)
    expect(await getSession()).toBeNull()
    expect(await getOptionalAccount()).toBeNull()
    await signedIn({ username: null })
    expect(await getOptionalAccount()).toBeNull()
    const me = await signedIn({ username: 'painter_two', email: 'two@example.com' })
    await db.user.update({ where: { id: me.id }, data: { name: 'Two', image: 'https://example.com/a.png' } })
    expect(await getOptionalAccount()).toEqual({ id: me.id, username: 'painter_two', email: 'two@example.com', name: 'Two', image: 'https://example.com/a.png', role: 'USER' })
  })

  it('requireSession sends a visitor to log in, and lets an account without a username through', async () => {
    await signInAs(null)
    expect(await navigation(requireSession)).toBe('redirect /login')
    const fresh = await signedIn({ username: null })
    expect((await requireSession()).user.id).toBe(fresh.id)
  })

  it('requireAccount sends a visitor to log in and a new account to choose a username', async () => {
    await signInAs(null)
    expect(await navigation(requireAccount)).toBe('redirect /login')
    await signedIn({ username: null })
    expect(await navigation(requireAccount)).toBe('redirect /welcome')
    const me = await signedIn({ username: 'painter_three' })
    expect(await requireAccount()).toEqual({ id: me.id, username: 'painter_three', email: me.email, name: null, image: null, role: 'USER' })
  })

  it('requireAdmin shows "not found" to anyone but an admin', async () => {
    await signInAs(null)
    expect(await navigation(requireAdmin)).toBe('not found')
    await signedIn({ username: null, role: 'ADMIN' })
    expect(await navigation(requireAdmin)).toBe('not found')
    await signedIn()
    expect(await navigation(requireAdmin)).toBe('not found')
    const admin = await signedIn({ role: 'ADMIN' })
    expect(await requireAdmin()).toMatchObject({ id: admin.id, role: 'ADMIN' })
  })
})

describe('setUsername', () => {
  it('claims a username for the caller only', async () => {
    const other = await makeUser({ username: null })
    const me = await signedIn({ username: null })
    expect(await setUsername(form({ username: 'New_Painter' }))).toEqual({ ok: true, data: undefined })
    expect((await db.user.findUniqueOrThrow({ where: { id: me.id } })).username).toBe('new_painter')
    expect((await db.user.findUniqueOrThrow({ where: { id: other.id } })).username).toBeNull()
    expect(revalidated()).toEqual([['/', 'layout']])
    expect(await setUsername(form({ username: 'another_name' }))).toEqual({ ok: false, error: 'You already have a username.' })
  })

  it('refuses a visitor, a bad or taken name, and a deleted account', async () => {
    await makeUser({ username: 'taken_name' })
    await signInAs(null)
    expect(await setUsername(form({ username: 'free_name' }))).toEqual({ ok: false, error: 'You need to be logged in to do that.' })
    const me = await signedIn({ username: null })
    expect(await setUsername(form({}))).toMatchObject({ ok: false })
    expect(await setUsername(form({ username: 'admin' }))).toMatchObject({ ok: false })
    expect(await setUsername(form({ username: 'Taken_Name' }))).toEqual({ ok: false, error: 'That username is taken. Please choose another.' })
    expect((await db.user.findUniqueOrThrow({ where: { id: me.id } })).username).toBeNull()
  })

  it('sets one name when two requests race (two tabs), never both', async () => {
    const me = await signedIn({ username: null })
    const results = await Promise.all([setUsername(form({ username: 'first_tab' })), setUsername(form({ username: 'second_tab' }))])
    expect(results.filter((r) => r.ok)).toHaveLength(1)
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, error: 'You already have a username.' }])
    const name = (await db.user.findUniqueOrThrow({ where: { id: me.id } })).username
    expect(name).toBe(results[0]!.ok ? 'first_tab' : 'second_tab')
  })

  it('passes on database errors other than a taken name', async () => {
    await signedIn({ username: null })
    await db.$executeRaw`alter table "User" add constraint test_refuse check (username is null or username <> 'refused_name')`
    try {
      await expect(setUsername(form({ username: 'refused_name' }))).rejects.toThrow(/test_refuse/)
    } finally {
      await db.$executeRaw`alter table "User" drop constraint test_refuse`
    }
  })

  it('setUsernameAction goes home on success and returns the error otherwise', async () => {
    await signedIn({ username: null })
    expect(await setUsernameAction(null, form({ username: 'x' }))).toMatchObject({ ok: false })
    expect(await navigation(() => setUsernameAction(null, form({ username: 'good_name' })))).toBe('redirect /')
  })
})

describe('deleteAccount', () => {
  it('deletes the caller’s account, data and log-in links after the username is typed, and logs out', async () => {
    const other = await makeUser()
    await db.project.create({ data: { userId: other.id, name: 'Stays' } })
    const me = await signedIn({ username: 'leaving_now' })
    await db.project.create({ data: { userId: me.id, name: 'Goes' } })
    await db.collectionItem.create({ data: { userId: me.id, paintId: 'p' } })
    await db.verificationToken.create({ data: { identifier: me.email, token: 'mine', expires: new Date(Date.now() + 60_000) } })
    await db.verificationToken.create({ data: { identifier: other.email, token: 'theirs', expires: new Date(Date.now() + 60_000) } })

    expect(await deleteAccount(null, form({ confirm: 'wrong' }))).toEqual({ ok: false, error: 'Type your username, leaving_now, to confirm.' })
    expect(await deleteAccount(null, form({}))).toMatchObject({ ok: false })
    expect(await navigation(() => deleteAccount(null, form({ confirm: '  Leaving_Now ' })))).toBe('redirect /?deleted=1')

    expect(await db.user.count({ where: { id: me.id } })).toBe(0)
    expect(await db.project.count({ where: { userId: me.id } })).toBe(0)
    expect(await db.collectionItem.count({ where: { userId: me.id } })).toBe(0)
    expect(await db.session.count({ where: { userId: me.id } })).toBe(0)
    expect((await db.verificationToken.findMany({ select: { token: true } })).map((t) => t.token)).toEqual(['theirs'])
    expect(await db.project.count({ where: { userId: other.id } })).toBe(1)
    expect(request.cookies.has(SESSION_COOKIE)).toBe(false)
    expect(revalidated()).toEqual([['/', 'layout']])
  })

  it('refuses a visitor and an account without a username', async () => {
    await signInAs(null)
    expect(await deleteAccount(null, form({ confirm: 'x' }))).toEqual({ ok: false, error: 'You need to be logged in to do that.' })
    const fresh = await signedIn({ username: null })
    expect(await deleteAccount(null, form({ confirm: '' }))).toEqual({ ok: false, error: 'You need to be logged in to do that.' })
    expect(await db.user.count({ where: { id: fresh.id } })).toBe(1)
  })
})

describe('log-in and log-out actions', () => {
  it('signInWithEmail makes a log-in link and goes to the check-email page', async () => {
    await signInAs(null)
    expect(await navigation(() => signInWithEmail(form({ email: '  someone@example.com ' })))).toBe('redirect /login/check-email')
    expect(await db.verificationToken.count({ where: { identifier: 'someone@example.com' } })).toBe(1)
  })

  it('signInWithEmail sends a missing or malformed email back to the log-in page', async () => {
    expect(await navigation(() => signInWithEmail(form({})))).toBe('redirect /login?error=MissingEmail')
    expect(await navigation(() => signInWithEmail(form({ email: 'not an email' })))).toBe('redirect /login?error=EmailSignInError')
    expect(await navigation(() => signInWithEmail(form({ email: 'a@b@example.com' })))).toBe('redirect /login?error=EmailSignInError')
    expect(await db.verificationToken.count()).toBe(0)
  })

  it('signInWithGoogle, with Google not set up, goes to Auth.js’s log-in page', async () => {
    // The button only shows when Google is set up (isGoogleEnabled); this is a direct call.
    expect(await navigation(signInWithGoogle)).toBe('redirect http://localhost:3000/api/auth/signin?callbackUrl=%2Fwelcome')
  })

  it('signInWithEmail reports an Auth.js error, such as the database refusing the link', async () => {
    await db.$executeRaw`alter table "VerificationToken" add constraint test_refuse check (identifier <> 'refused@example.com')`
    try {
      expect(await navigation(() => signInWithEmail(form({ email: 'refused@example.com' })))).toBe('redirect /login?error=AdapterError')
    } finally {
      await db.$executeRaw`alter table "VerificationToken" drop constraint test_refuse`
    }
  })

  it('passes on errors that are not Auth.js’s own', async () => {
    request.outside = true
    await expect(signInWithEmail(form({ email: 'someone@example.com' }))).rejects.toThrow('`headers` was called outside a request scope.')
    await expect(signInWithGoogle()).rejects.toThrow('`headers` was called outside a request scope.')
  })

  it('signOutAction ends the session and goes home', async () => {
    const me = await signedIn()
    expect(await navigation(signOutAction)).toBe('redirect /')
    expect(await db.session.count({ where: { userId: me.id } })).toBe(0)
    expect(request.cookies.has(SESSION_COOKIE)).toBe(false)
  })
})

describe('log-in links', () => {
  const open = (query: string) => handlers.GET(new NextRequest(`http://localhost:3000/api/auth/callback/resend?${query}`))

  it('a link signs in once, and a used or made-up link comes back to the log-in page to explain', async () => {
    await signInAs(null)
    const link = await makeDevLoginUrl('new@example.com')

    const first = await handlers.GET(new NextRequest(link.href))
    expect(first.headers.get('location')).toBe('http://localhost:3000/welcome')
    const user = await db.user.findUniqueOrThrow({ where: { email: 'new@example.com' } })
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1)

    const again = await handlers.GET(new NextRequest(link.href))
    expect(again.headers.get('location')).toBe('http://localhost:3000/login?error=Verification')
    expect((await open('token=made-up&email=new%40example.com')).headers.get('location')).toBe('http://localhost:3000/login?error=Verification')
  })
})
