import Link from 'next/link'

import type { MatchKind } from '@/lib/match-kind'
import { matchesHref } from '@/lib/match-url'

interface Props {
  /** Filters worth offering for this list. A toggle shows only when its pair is offered. */
  kinds: MatchKind[]
  active: MatchKind | null
  /** Page path without a query. */
  basePath: string
  brand: string | null
  own: boolean
}

const GROUPS = [
  { only: 'metallic', none: 'no-metallic', word: 'metallics', icon: 'M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z' },
  { only: 'wash', none: 'no-wash', word: 'washes', icon: 'M12 2.5c3.3 4.3 6.5 8 6.5 11.7a6.5 6.5 0 0 1-13 0C5.5 10.5 8.7 6.8 12 2.5Z' },
] as const

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Text toggles beside the brand filter, one per kind the list has (metallics, washes). Each tap
 * moves on a step: all paints, then only that kind, then none of it, then all again. One kind
 * filter applies at a time, so turning one on clears the other. Plain links, so they work
 * without JavaScript.
 */
export function KindToggles({ kinds, active, basePath, brand, own }: Props) {
  const groups = GROUPS.filter((g) => kinds.includes(g.only))
  if (groups.length === 0) return null
  return (
    <>
      {groups.map((g) => {
        const state = active === g.only ? 'only' : active === g.none ? 'none' : 'all'
        const next = state === 'all' ? g.only : state === 'only' ? g.none : null
        const label = state === 'only' ? `Only ${g.word}` : state === 'none' ? `No ${g.word}` : cap(g.word)
        const hint = state === 'all' ? `Show only ${g.word}` : state === 'only' ? `Hide ${g.word}` : `Show ${g.word} again`
        return (
          <Link
            key={g.only}
            href={matchesHref(basePath, { brand, own, kind: next })}
            scroll={false}
            title={hint}
            aria-current={state === 'all' ? undefined : 'true'}
            className={`inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-sm hover:underline focus-visible:outline-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
              state === 'all' ? 'font-medium text-neutral-600 dark:text-neutral-400' : 'font-semibold text-neutral-900 dark:text-neutral-100'
            }`}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="currentColor">
              <path d={g.icon} />
            </svg>
            {label}
          </Link>
        )
      })}
    </>
  )
}
