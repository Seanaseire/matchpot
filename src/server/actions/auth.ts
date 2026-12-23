'use server'

import { AuthError } from 'next-auth'
import { redirect } from 'next/navigation'

import { isEmailEnabled, providerIds, signIn, signOut } from '@/lib/auth'

/**
 * Log-in and log-out actions.
 *
 * `signIn` and `signOut` work by throwing a redirect, so any `catch` must rethrow anything
 * that is not an `AuthError`, or it swallows the navigation and nothing happens.
 */

export async function signInWithEmail(formData: FormData): Promise<void> {
  // Actions can be called directly, so refuse here too when links cannot be delivered.
  if (!isEmailEnabled) redirect('/login')
  const email = String(formData.get('email') ?? '').trim()
  if (!email) redirect('/login?error=MissingEmail')
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(email)) redirect('/login?error=EmailSignInError')

  let sent: string
  try {
    // `redirect: false`, then our own redirect to the check-email page. Auth.js's own
    // redirect from a server action can arrive as a POST in Next 16, which it does not handle.
    sent = await signIn(providerIds.email, { email, redirect: false, redirectTo: '/welcome' })
  } catch (error) {
    if (error instanceof AuthError) redirect(`/login?error=${encodeURIComponent(error.type)}`)
    throw error
  }
  // With `redirect: false`, a link that could not be made or sent (a malformed address, say)
  // comes back as the address of Auth.js's error page, not as a thrown error.
  if (new URL(sent, 'http://localhost').searchParams.has('error')) redirect('/login?error=EmailSignInError')
  redirect('/login/check-email')
}

export async function signInWithGoogle(): Promise<void> {
  // The address to go to: Google, or, if anything fails, the log-in page with the error
  // (pages.error in src/lib/auth.ts). As above, Next's redirect rather than Auth.js's.
  // with redirect set to true, Auth.js throws the same redirect to the same address itself. The two differ only in the HTTP method of the redirect in a real Next server (see signInWithEmail), which no test here can observe.
  redirect(await signIn(providerIds.google, { redirect: false, redirectTo: '/welcome' }))
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirect: false })
  redirect('/')
}
