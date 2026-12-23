import Link from 'next/link'

import { AdminActionButton } from '@/components/AdminActionButton'
import { formatDate } from '@/lib/dates'
import { PAINT_ISSUE_LABELS, type PaintIssue } from '@/lib/paint-report'
import { resolvePaintReport } from '@/server/actions/admin'
import { adminColourReports } from '@/server/queries/admin'

export const metadata = { title: 'Colours' }

const issueLabel = (issue: string) => PAINT_ISSUE_LABELS[issue as PaintIssue] ?? issue

/** Reports from the flag on paint pages that a colour looks wrong. */
export default async function AdminColours({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const rawPage = Number.parseInt((await searchParams).page ?? '', 10)
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const { open, openTotal, openPage, openPages, resolved } = await adminColourReports(page)
  return (
    <div className="space-y-12">
      <section>
        <h2 className="text-lg font-semibold">Open reports <span className="font-normal text-neutral-500">({openTotal})</span></h2>
        <p className="mt-1 max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
          Imported colours are replaced when the catalogue is reseeded, so a correction belongs in the source data. Resolve a report once it is dealt with.
        </p>
        {open.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">No open reports.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            {open.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
                <div className="flex min-w-0 flex-1 gap-3">
                  {/* The colour now, and the colour suggested, side by side. */}
                  <span aria-hidden="true" className="flex h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
                    <span className="flex-1" style={{ backgroundColor: r.paint?.hex ?? 'transparent' }} title="Now" />
                    {r.suggestedHex && <span className="flex-1" style={{ backgroundColor: r.suggestedHex }} title="Suggested" />}
                  </span>
                  <div className="min-w-0">
                    <p>
                      {r.paint ? (
                        <Link href={`/paints/${r.paint.id}`} target="_blank" className="font-medium underline underline-offset-2">
                          {r.paint.brandName} {r.paint.name}
                        </Link>
                      ) : (
                        <span className="font-medium">{r.paintId} (no longer in the catalogue)</span>
                      )}
                      <span className="text-neutral-600 dark:text-neutral-400"> · {issueLabel(r.issue)}</span>
                      {r.samePaint > 1 && <span className="ml-2 rounded-full bg-neutral-900 px-2 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-900">{r.samePaint} reports</span>}
                    </p>
                    <p className="font-mono text-xs text-neutral-600 dark:text-neutral-400">
                      {r.paint?.hex ?? '?'}
                      {r.suggestedHex ? ` → ${r.suggestedHex}` : ''}
                      {r.paint?.range ? ` · ${r.paint.range}` : ''}
                    </p>
                    {r.note && <p className="mt-0.5 break-words">&ldquo;{r.note}&rdquo;</p>}
                    <p className="text-xs text-neutral-500">From {r.reporter?.username ?? 'a deleted account'} · {formatDate(r.createdAt)}</p>
                  </div>
                </div>
                <AdminActionButton action={resolvePaintReport} args={{ reportId: r.id }} label="Resolve" />
              </li>
            ))}
          </ul>
        )}
        {openPages > 1 && (
          <nav aria-label="Report pages" className="mt-4 flex items-center gap-4 text-sm">
            {openPage > 1 && <Link href={`/admin/colours?page=${openPage - 1}`} className="font-semibold underline underline-offset-4">Previous</Link>}
            <span className="text-neutral-500">Page {openPage} of {openPages}</span>
            {openPage < openPages && <Link href={`/admin/colours?page=${openPage + 1}`} className="font-semibold underline underline-offset-4">Next</Link>}
          </nav>
        )}
      </section>

      {resolved.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Recently resolved</h2>
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            {resolved.map((r) => (
              <li key={r.id} className="py-2 text-neutral-600 dark:text-neutral-400">
                {r.paint ? `${r.paint.brandName} ${r.paint.name}` : r.paintId} · {issueLabel(r.issue)}
                {r.resolvedAt ? ` · ${formatDate(r.resolvedAt)}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
