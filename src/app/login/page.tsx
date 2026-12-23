import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { SiteHeader } from '@/components/SiteHeader'
import { isEmailEnabled, isGoogleEnabled, isLoginAvailable } from '@/lib/auth'
import { getSession } from '@/lib/auth-helpers'
import { MINIMUM_AGE } from '@/lib/legal'
import { signInWithEmail, signInWithGoogle } from '@/server/actions/auth'

export const metadata: Metadata = { title: 'Log in' }

const ERROR_MESSAGES: Record<string, string> = {
  MissingEmail: 'Please enter an email address.',
  EmailSignInError: 'That log-in link could not be sent. Check the email address and try again.',
  Verification: 'That link has expired or has already been used. Please ask for another.',
  OAuthAccountNotLinked: 'An account already uses that email address. Log in the way you did the first time.',
  AccessDenied: 'Log-in was declined.',
}

const FIELD =
  'mt-1 w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-base shadow-sm ring-1 ring-black/5 outline-none focus:border-neutral-500 focus:ring-4 focus:ring-neutral-200 dark:border-neutral-700 dark:bg-neutral-900 dark:ring-white/10 dark:focus:ring-neutral-800'
const PRIMARY =
  'w-full rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:focus-visible:outline-white'
const SECONDARY =
  'w-full rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-semibold shadow-sm ring-1 ring-black/5 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:ring-white/10 dark:hover:bg-neutral-800 dark:focus-visible:outline-white'

/** Log in with an email link, or Google when it is set up. Only saving and submitting need it. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const session = await getSession()
  if (session?.user?.id) redirect(session.user.username ? '/' : '/welcome')

  const { error } = await searchParams
  const code = typeof error === 'string' ? error : null
  const message = code ? (ERROR_MESSAGES[code] ?? 'Something went wrong logging in. Please try again.') : null

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:items-center">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold">Log in</h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            There are no passwords. Enter your email and we will send you a link. You only need an account to save
            palettes and submit paints.
          </p>

          {message && (
            <p
              role="alert"
              className="mt-6 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
            >
              {message}
            </p>
          )}

          {!isLoginAvailable && (
            <p role="status" className="mt-6 rounded-xl border border-neutral-200 px-3 py-2 text-sm dark:border-neutral-800">
              Logging in is not available yet. Searching, harmonies and palettes all work without an account.
            </p>
          )}

          {isEmailEnabled && (
            <form action={signInWithEmail} className="mt-6 space-y-3">
              <div>
                <label htmlFor="email" className="block text-sm font-medium">
                  Email address
                </label>
                <input id="email" name="email" type="email" autoComplete="email" required maxLength={254} className={FIELD} />
              </div>
              <button type="submit" className={PRIMARY}>
                Send me a link
              </button>
            </form>
          )}

          {isGoogleEnabled ? (
            <>
              {isEmailEnabled && (
                <div className="my-6 flex items-center gap-3" aria-hidden="true">
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  <span className="text-xs tracking-wide text-neutral-500 uppercase">or</span>
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                </div>
              )}
              <form action={signInWithGoogle} className={isEmailEnabled ? '' : 'mt-6'}>
                <button type="submit" className={SECONDARY}>
                  Continue with Google
                </button>
              </form>
            </>
          ) : process.env.NODE_ENV === 'development' ? (
            // Names environment variables, so for developers only.
            <p className="mt-6 text-xs text-neutral-500">
              Google log-in is not set up. Set AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET to turn it on.
            </p>
          ) : null}

          {isLoginAvailable && (
            <p className="mt-6 text-xs text-neutral-600 dark:text-neutral-400">
              By continuing you agree to the{' '}
              <Link href="/terms" className="underline underline-offset-2 hover:no-underline">Terms of service</Link> and confirm you are{' '}
              {MINIMUM_AGE} or over. The <Link href="/privacy" className="underline underline-offset-2 hover:no-underline">Privacy policy</Link>{' '}
              explains how your data is used.
            </p>
          )}

          <p className="mt-8 text-sm">
            <Link href="/" className="underline hover:no-underline">
              Back to Matchpot
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
