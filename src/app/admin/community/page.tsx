import Link from 'next/link'

import { AdminActionButton } from '@/components/AdminActionButton'
import { formatDate } from '@/lib/dates'
import { deleteProjectAsAdmin, dismissReport, hideProject, unhideProject } from '@/server/actions/admin'
import { adminCommunity } from '@/server/queries/admin'

export const metadata = { title: 'Community' }

/** Reports, public projects, and projects hidden by a moderator. */
export default async function AdminCommunity({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const rawPage = Number.parseInt((await searchParams).page ?? '', 10)
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const { reports, reportsTotal, reportPage, reportPages, publicProjects, hidden } = await adminCommunity(page)
  const row = 'flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3'
  return (
    <div className="space-y-12">
      <section>
        <h2 className="text-lg font-semibold">Open reports <span className="font-normal text-neutral-500">({reportsTotal})</span></h2>
        {reports.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">No open reports.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            {reports.map((r) => (
              <li key={r.id} className={row}>
                <div className="min-w-0 flex-1">
                  <p>
                    {r.project.slug && r.project.isPublic ? (
                      <Link href={`/p/${r.project.slug}`} target="_blank" className="font-medium underline underline-offset-2">{r.project.name}</Link>
                    ) : (
                      <span className="font-medium">{r.project.name}</span>
                    )}{' '}
                    <span className="text-neutral-600 dark:text-neutral-400">by {r.project.user.username}</span>
                  </p>
                  <p className="mt-0.5 break-words">&ldquo;{r.reason}&rdquo;</p>
                  <p className="text-xs text-neutral-500">From {r.reporter?.username ?? 'a deleted account'} · {formatDate(r.createdAt)}</p>
                </div>
                <div className="flex flex-wrap items-start gap-1">
                  <AdminActionButton action={dismissReport} args={{ reportId: r.id }} label="Dismiss" />
                  <AdminActionButton action={hideProject} args={{ projectId: r.project.id }} label="Hide project" confirm={`Hide ${r.project.name}? It becomes private and its owner cannot make it public again.`} danger />
                </div>
              </li>
            ))}
          </ul>
        )}
        {reportPages > 1 && (
          <nav aria-label="Report pages" className="mt-4 flex items-center gap-4 text-sm">
            {reportPage > 1 && <Link href={`/admin/community?page=${reportPage - 1}`} className="font-semibold underline underline-offset-4">Previous</Link>}
            <span className="text-neutral-500">Page {reportPage} of {reportPages}</span>
            {reportPage < reportPages && <Link href={`/admin/community?page=${reportPage + 1}`} className="font-semibold underline underline-offset-4">Next</Link>}
          </nav>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold">Public projects <span className="font-normal text-neutral-500">({publicProjects.length})</span></h2>
        {publicProjects.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">No public projects yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            {publicProjects.map((p) => (
              <li key={p.id} className={row}>
                <div className="min-w-0 flex-1">
                  <Link href={`/p/${p.slug}`} target="_blank" className="font-medium underline underline-offset-2">{p.name}</Link>{' '}
                  <span className="text-neutral-600 dark:text-neutral-400">
                    by {p.user.username} · {p._count.palettes} {p._count.palettes === 1 ? 'palette' : 'palettes'}{p._count.reports ? ` · ${p._count.reports} ${p._count.reports === 1 ? 'report' : 'reports'}` : ''}
                    {p.publishedAt ? ` · ${formatDate(p.publishedAt)}` : ''}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  <AdminActionButton action={hideProject} args={{ projectId: p.id }} label="Hide" confirm={`Hide ${p.name}?`} />
                  <AdminActionButton action={deleteProjectAsAdmin} args={{ projectId: p.id }} label="Delete" confirm={`Delete ${p.name} and its palettes for good?`} danger />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hidden.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold">Hidden by a moderator</h2>
          <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            {hidden.map((p) => (
              <li key={p.id} className={row}>
                <span>
                  <span className="font-medium">{p.name}</span> <span className="text-neutral-600 dark:text-neutral-400">by {p.user.username} · {p.hiddenAt ? formatDate(p.hiddenAt) : ''}</span>
                </span>
                <div className="flex gap-1">
                  <AdminActionButton action={unhideProject} args={{ projectId: p.id }} label="Allow again" />
                  <AdminActionButton action={deleteProjectAsAdmin} args={{ projectId: p.id }} label="Delete" confirm={`Delete ${p.name} for good?`} danger />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
