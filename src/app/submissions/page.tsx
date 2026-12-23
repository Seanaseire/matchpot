import type { Metadata } from 'next'
import Link from 'next/link'

import { BUTTON, PRIMARY } from '@/components/button-styles'
import { Page } from '@/components/Page'
import { SubmissionList } from '@/components/SubmissionList'
import { WithdrawSubmission } from '@/components/WithdrawSubmission'
import { requireAccount } from '@/lib/auth-helpers'
import { listMySubmissions } from '@/server/queries/submissions'

export const metadata: Metadata = { title: 'My submissions' }

/** The paints the account has submitted, and what happened to them. Only the owner sees this. */
export default async function MySubmissionsPage() {
  const account = await requireAccount()
  const rows = await listMySubmissions(account.id)

  return (
    <Page width="3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">My submissions</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">Paints you have suggested. Only you and the moderators can see them.</p>
        </div>
        <Link href="/submit" className={PRIMARY}>
          Submit a paint
        </Link>
      </div>
      {rows.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700">
          <p className="font-medium">No submissions yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">If a paint is missing from Matchpot, submit it and a moderator will add it.</p>
          <Link href="/submit" className={`${BUTTON} mt-5`}>
            Submit a paint
          </Link>
        </div>
      ) : (
        <div className="mt-6">
          <SubmissionList rows={rows} actions={(r) => (r.status === 'PENDING' ? <WithdrawSubmission id={r.id} name={r.name} /> : null)} />
        </div>
      )}
    </Page>
  )
}
