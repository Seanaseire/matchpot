'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { auth, signOut } from '@/lib/auth'
import { db } from '@/lib/db'
import { setUsernameSchema } from '@/lib/validations/user'

/**
 * Server actions are public endpoints. Each one must, in order: read the session and refuse
 * if there is none, validate the input with Zod, and check the caller owns what it changes.
 * The user id always comes from the session, never from the form.
 */

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string }

/**
 * Claim a username, completing the account. Only writes the caller's own row, and refuses to
 * change a username that is already set. One conditional update does both, so two requests at
 * once (two tabs) cannot both set a name: the second finds a username already there.
 */
export async function setUsername(formData: FormData): Promise<ActionResult> {
  const session = await auth()
  if (!session?.user.id) return { ok: false, error: 'You need to be logged in to do that.' }

  const parsed = setUsernameSchema.safeParse({ username: formData.get('username') ?? '' })
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message }

  try {
    const { count } = await db.user.updateMany({ where: { id: session.user.id, username: null }, data: { username: parsed.data.username } })
    if (count === 0) return { ok: false, error: 'You already have a username.' }
  } catch (error) {
    // Two people can race for the same name. The unique index decides.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, error: 'That username is taken. Please choose another.' }
    }
    throw error
  }

  revalidatePath('/', 'layout')
  return { ok: true, data: undefined }
}

/** For the /welcome form (useActionState): returns an error, or goes to the home page. */
export async function setUsernameAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const result = await setUsername(formData)
  if (result.ok) redirect('/')
  return result
}

/**
 * Deletes the caller's account and everything in it: log-in methods, sessions, projects and
 * their palettes, and the collection (all removed with the user by the database's cascades),
 * plus any unused log-in links for the email address. The caller confirms by typing their
 * username. Logs out first: Auth.js fails if its session row is already gone.
 */
export async function deleteAccount(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const session = await auth()
  const userId = session?.user.id
  const username = session?.user.username
  if (!userId || !username) return { ok: false, error: 'You need to be logged in to do that.' }

  const typed = String(formData.get('confirm') ?? '').trim().toLowerCase()
  if (typed !== username) return { ok: false, error: `Type your username, ${username}, to confirm.` }

  // The row exists: the session was just read from it, and deleting a user deletes its sessions.
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })

  await signOut({ redirect: false })
  await db.$transaction([
    db.verificationToken.deleteMany({ where: { identifier: user.email } }),
    db.user.delete({ where: { id: userId } }),
  ])

  revalidatePath('/', 'layout')
  redirect('/?deleted=1')
}