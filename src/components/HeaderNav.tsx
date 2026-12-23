'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** Text links in the desktop header. The current section is darker and underlined. */
export function HeaderNav({ links }: { links: Array<{ href: string; label: string }> }) {
  const path = usePathname()
  return (
    <nav aria-label="Main" className="flex items-center gap-6 text-sm font-medium">
      {links.map((l) => {
        const current = path === l.href || path.startsWith(`${l.href}/`)
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={current ? 'page' : undefined}
            className={`rounded py-1 underline-offset-[6px] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
              current
                ? 'text-neutral-900 underline decoration-2 dark:text-neutral-100'
                : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
            }`}
          >
            {l.label}
          </Link>
        )
      })}
    </nav>
  )
}
