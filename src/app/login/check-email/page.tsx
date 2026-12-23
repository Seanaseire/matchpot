import type { Metadata } from 'next'
import Link from 'next/link'

import { SiteHeader } from '@/components/SiteHeader'

export const metadata: Metadata = { title: 'Check your email' }

export default function CheckEmailPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:items-center">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold">Check your email</h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            We have sent you a link to log in. It works once, and expires in 24 hours.
          </p>
          {process.env.NODE_ENV === 'development' && (
            <p className="mt-4 rounded-xl border border-neutral-200 px-3 py-2 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-400">
              Running locally with no email set up? The link is printed in the dev server terminal.
            </p>
          )}
          <p className="mt-8 text-sm">
            <Link href="/login" className="underline hover:no-underline">
              Use a different email address
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
