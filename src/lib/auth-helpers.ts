import { cache } from 'react'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import type { Session } from 'next-auth'

import { auth } from '@/lib/auth'

/**
 * The session, read once per request. Several parts of a page can ask (the header, the page
 * itself), and `cache` makes them share one read. `connection()` keeps it out of prerendering:
 * a session only exists for a real request.
 */
export const getSession = cache(async () => {
  await connection()
  return auth()
})

/**
 * Being signed in and having an account are different states. The adapter creates the User
 * row at the first sign-in, so someone can hold a session with no username yet. Anything that
 * attributes content to a person (a saved palette, a submission) needs a full account.
 */
export interface Account {
  id: string
  username: string
  email: string
  name: string | null
  image: string | null
  role: 'USER' | 'ADMIN'
}

function toAccount(session: Session | null): Account | null {
  if (!session?.user.id || !session.user.username) return null
  return {
    id: session.user.id,
    username: session.user.username,
    // Required on the User row, and Auth.js copies it onto the session.
    email: session.user.email!,
    name: session.user.name ?? null,
    image: session.user.image ?? null,
    role: session.user.role === 'ADMIN' ? 'ADMIN' : 'USER',
  }
}

/** The session, or a redirect to log in. Does not require a username. */
export async function requireSession() {
  const session = await getSession()
  if (!session?.user.id) redirect('/login')
  return session
}

/** A full account, or a redirect: to log in, or to /welcome to choose a username. */
export async function requireAccount(): Promise<Account> {
  const session = await getSession()
  if (!session?.user.id) redirect('/login')
  if (!session.user.username) redirect('/welcome')
  return toAccount(session)!
}

/** The current account if there is one, without redirecting. For headers and public pages. */
export async function getOptionalAccount(): Promise<Account | null> {
  return toAccount(await getSession())
}

/**
 * An admin account, or the normal "not found" page, so a visitor who is not an admin is not
 * told an admin area exists. Call it in every admin page and every admin action.
 */
export async function requireAdmin(): Promise<Account> {
  const account = toAccount(await getSession())
  if (!account || account.role !== 'ADMIN') notFound()
  return account
}
