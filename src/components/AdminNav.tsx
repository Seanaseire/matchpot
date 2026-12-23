'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/submissions', label: 'Submissions', count: 'submissions' },
  { href: '/admin/community', label: 'Community', count: 'community' },
  { href: '/admin/colours', label: 'Colours', count: 'colours' },
  { href: '/admin/users', label: 'Users' },
] as const

/** Tabs for the admin pages, with counts of what is waiting. */
export function AdminNav({ counts }: { counts: { submissions: number; community: number; colours: number } }) {
  const path = usePathname()
  return (
    <nav aria-label="Admin" className="mt-4 flex gap-6 overflow-x-auto border-b border-neutral-200 text-sm font-medium dark:border-neutral-800">
      {TABS.map((t) => {
        const current = t.href === '/admin' ? path === '/admin' : path.startsWith(t.href)
        const n = 'count' in t ? counts[t.count] : 0
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? 'page' : undefined}
            className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 ${
              current ? 'border-neutral-900 text-neutral-900 dark:border-neutral-100 dark:text-neutral-100' : 'border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
            }`}
          >
            {t.label}
            {/* Read as "Submissions 3 waiting": the visible words first, so voice control finds the tab. */}
            {n > 0 && ' '}
            {n > 0 && (
              <span className="rounded-full bg-neutral-900 px-1.5 text-xs leading-5 text-white dark:bg-white dark:text-neutral-900">
                {n}
                <span className="sr-only"> waiting</span>
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
