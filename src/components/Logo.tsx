import Link from 'next/link'

import { wordmarkFont } from '@/app/fonts'

// A colour wheel: the full hue range around a circle.
const SPECTRUM = 'conic-gradient(from 0deg, #ff3b3b, #ffb21e, #f4e72a, #45d46b, #22c3e6, #3d6cf0, #a347e6, #f03ba0, #ff3b3b)'

/**
 * Spectrum mark and wordmark. Links to the home page.
 * `frosted` puts it on a white pill, matching Log in, so it stays readable over the paint grid.
 */
export function Logo({ frosted = false }: { frosted?: boolean }) {
  return (
    <Link
      href="/"
      className={`flex shrink-0 items-center gap-2.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
        frosted
          ? 'border border-white bg-white dark:border-neutral-800 dark:bg-neutral-900 py-1 pr-4 pl-1 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)] ring-1 ring-black/5 max-sm:pr-1'
          : ''
      }`}
    >
      <span
        aria-hidden="true"
        className="relative size-8 rounded-full shadow-sm ring-1 ring-black/10"
        style={{ background: SPECTRUM }}
      >
        <span className="absolute inset-[30%] rounded-full bg-white/90 ring-1 ring-black/5 dark:bg-neutral-900/90 dark:ring-white/10" />
      </span>
      <span className={`${wordmarkFont.className} text-[1.375rem] leading-none ${frosted ? 'max-sm:sr-only' : ''}`}>Matchpot</span>
    </Link>
  )
}
