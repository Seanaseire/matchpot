import Link from 'next/link'

import { attributeLabel } from '@/lib/attributes'
import { formatDate } from '@/lib/dates'
import type { SubmissionRow } from '@/server/queries/submissions'

const STATUS = {
  PENDING: { label: 'Waiting for review', cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  APPROVED: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' },
  REJECTED: { label: 'Not added', cls: 'bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200' },
} as const

/** Submissions as rows. `actions` renders extra controls per row (withdraw, approve, reject). */
export function SubmissionList({ rows, actions }: { rows: SubmissionRow[]; actions?: (row: SubmissionRow) => React.ReactNode }) {
  return (
    <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4">
          <span aria-hidden="true" className="size-12 shrink-0 rounded-lg border border-neutral-200 dark:border-neutral-800" style={{ backgroundColor: r.hex }} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{r.name}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {[r.brandName, r.code, r.range, r.type && attributeLabel(r.type), r.finish && attributeLabel(r.finish), r.hex].filter(Boolean).join(' · ')}
            </p>
            <p className="text-xs text-neutral-500">
              {r.submitter ? `From ${r.submitter} · ` : ''}
              {formatDate(r.createdAt)}
            </p>
            {r.note && <p className="mt-1 text-sm break-words text-neutral-700 dark:text-neutral-300">&ldquo;{r.note}&rdquo;</p>}
            {r.reviewNote && <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">Reviewer: {r.reviewNote}</p>}
            {r.paintId && (
              <Link href={`/paints/${r.paintId}`} className="mt-1 inline-block text-sm font-semibold underline underline-offset-4">
                See it in the catalogue
              </Link>
            )}
          </div>
          {actions?.(r)}
        </li>
      ))}
    </ul>
  )
}
