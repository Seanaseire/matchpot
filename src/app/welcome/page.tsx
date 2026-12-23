import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { SiteHeader } from '@/components/SiteHeader'
import { UsernameForm } from '@/components/UsernameForm'
import { requireSession } from '@/lib/auth-helpers'
import { MINIMUM_AGE } from '@/lib/legal'

export const metadata: Metadata = { title: 'Choose a username' }

/**
 * Finishing sign-up: choose a username. Needs a session but not a full account, so it is the
 * one page that must not use requireAccount (which redirects here, and would loop).
 */
export default async function WelcomePage() {
  const session = await requireSession()
  if (session.user.username) redirect('/')

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:items-center">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold">Nearly there</h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            You are logged in as {session.user.email}. Choose a username to finish.
          </p>
          <UsernameForm />
          <p className="mt-6 text-xs text-neutral-600 dark:text-neutral-400">
            By creating your account you agree to the{' '}
            <Link href="/terms" className="underline underline-offset-2 hover:no-underline">Terms of service</Link> and confirm you are{' '}
            {MINIMUM_AGE} or over. The <Link href="/privacy" className="underline underline-offset-2 hover:no-underline">Privacy policy</Link>{' '}
            explains how your data is used.
          </p>
        </div>
      </main>
    </div>
  )
}
