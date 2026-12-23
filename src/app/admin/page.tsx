import Link from 'next/link'

import { formatDate } from '@/lib/dates'
import { adminOverview } from '@/server/queries/admin'

export const metadata = { title: 'Overview' }

export default async function AdminOverview() {
  const o = await adminOverview()
  const stats = [
    { label: 'Paints waiting for review', value: o.pending, href: '/admin/submissions' },
    { label: 'Open reports', value: o.reports, href: '/admin/community' },
    { label: 'Accounts', value: o.users, note: `${o.admins} admin${o.admins === 1 ? '' : 's'}`, href: '/admin/users' },
    { label: 'Projects', value: o.projects, note: `${o.publicProjects} public` },
    { label: 'Palettes', value: o.palettes },
    { label: 'Paints in collections', value: o.collection },
    { label: 'Community paints', value: o.communityPaints, note: 'approved submissions' },
  ]
  return (
    <div className="space-y-10">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
        {stats.map((s) => (
          // The label is the link; its ::after covers the card, so the whole card opens it.
          <div key={s.label} className={`relative border-t border-neutral-200 pt-3 dark:border-neutral-800 ${s.href ? 'hover:opacity-80' : ''}`}>
            <dt className="text-sm text-neutral-600 dark:text-neutral-400">
              {s.href ? (
                <Link href={s.href} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-neutral-900 dark:focus-visible:after:outline-white">
                  {s.label}
                </Link>
              ) : (
                s.label
              )}
            </dt>
            <dd className="text-3xl font-bold tracking-tight">{s.value.toLocaleString('en-IE')}</dd>
            {s.note && <dd className="text-xs text-neutral-500">{s.note}</dd>}
          </div>
        ))}
      </dl>
      <section>
        <h2 className="text-lg font-semibold">Newest accounts</h2>
        <ul className="mt-3 divide-y divide-neutral-200 border-y border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
          {o.recent.map((u) => (
            <li key={u.id} className="flex flex-wrap justify-between gap-x-4 py-2.5">
              <span className="font-medium">{u.username ?? <span className="text-neutral-500">No username yet</span>}</span>
              <span className="text-neutral-600 dark:text-neutral-400">{u.email} · {formatDate(u.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
