import type { Metadata } from 'next'
import Link from 'next/link'

import { BUTTON } from '@/components/button-styles'
import { DeleteAccount } from '@/components/DeleteAccount'
import { Page } from '@/components/Page'
import { requireAccount } from '@/lib/auth-helpers'
import { formatLongDate } from '@/lib/dates'
import { accountSummary } from '@/server/queries/account'

export const metadata: Metadata = { title: 'Settings' }

/** The account: who is logged in, and deleting the account. Only the owner sees it. */
export default async function SettingsPage() {
  const account = await requireAccount()
  const summary = await accountSummary(account.id)

  const rows = [
    { label: 'Username', value: account.username },
    { label: 'Email', value: summary.email },
    { label: 'Logs in with', value: summary.google ? 'Google or an email link' : 'An email link' },
    ...(summary.since ? [{ label: 'Member since', value: formatLongDate(summary.since) }] : []),
  ]

  return (
    <Page width="2xl">
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Settings</h1>

      <section aria-labelledby="account-title" className="mt-8">
        <h2 id="account-title" className="text-lg font-semibold">
          Account
        </h2>
        <dl className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {rows.map((r) => (
            <div key={r.label} className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 py-3 text-sm">
              <dt className="text-neutral-600 dark:text-neutral-400">{r.label}</dt>
              <dd className="min-w-0 font-medium break-all">{r.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="collection-title" className="mt-12">
        <h2 id="collection-title" className="text-lg font-semibold">
          Collection
        </h2>
        {summary.collection > 0 ? (
          <>
            <p className="mt-1 max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
              Download your {summary.collection === 1 ? 'paint' : `${summary.collection} paints`} as a CSV file, in the same format as Import a list, so you can keep a copy or import it again.
            </p>
            <a href="/api/collection" download className={`${BUTTON} mt-4`}>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />
              </svg>
              Download CSV
            </a>
          </>
        ) : (
          <p className="mt-1 max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
            Your collection is empty. Once you add paints on{' '}
            <Link href="/collection" className="font-medium underline underline-offset-2">
              My collection
            </Link>
            , you can download them here as a CSV file.
          </p>
        )}
      </section>

      <section aria-labelledby="delete-title" className="mt-12">
        <h2 id="delete-title" className="text-lg font-semibold text-red-700 dark:text-red-400">
          Delete account
        </h2>
        <p className="mt-1 max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
          Deletes your account, your projects and palettes, your collection and your paint submissions, straight away. It cannot be undone.
        </p>
        <div className="mt-4">
          <DeleteAccount
            username={account.username}
            counts={{ projects: summary.projects, palettes: summary.palettes, collection: summary.collection }}
          />
        </div>
      </section>
    </Page>
  )
}
