'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

import { COFFEE_URL } from '@/lib/legal'

const LINK =
  'rounded px-1 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:text-neutral-100 dark:focus-visible:outline-white'

function Links() {
  return (
    <>
      <Link href="/terms" className={LINK}>
        Terms
      </Link>
      <span aria-hidden="true">&middot;</span>
      <Link href="/privacy" className={LINK}>
        Privacy
      </Link>
      <span aria-hidden="true">&middot;</span>
      <a href={COFFEE_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
        Buy me a coffee
      </a>
    </>
  )
}

/** Paint and colour pages: these show the links in the page instead (LegalLinksInline). */
const IN_PAGE = /^\/(paints|colour)\//

/**
 * Terms and Privacy, fixed in the bottom left corner on desktop (md and up). Not a footer:
 * small text on a faint backing so it reads over colour. Phones get these in the menu.
 * Comparison pages leave it out and show LegalLinksInline under the harmonies.
 */
export function LegalLinks() {
  const path = usePathname()
  if (IN_PAGE.test(path)) return null
  return (
    <nav
      aria-label="Legal"
      className="fixed bottom-3 left-3 z-20 hidden items-center rounded-md bg-paper/90 px-1 py-0.5 text-xs text-neutral-600 backdrop-blur md:flex dark:bg-neutral-950/90 dark:text-neutral-400"
    >
      <Links />
    </nav>
  )
}

/** The same links in the flow of a page, for the end of the comparison column. */
export function LegalLinksInline({ className = '' }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={`items-center text-xs text-neutral-500 dark:text-neutral-400 ${className}`}>
      <Links />
    </nav>
  )
}
