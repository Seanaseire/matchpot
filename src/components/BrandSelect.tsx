'use client'

import { useRouter } from 'next/navigation'
import { useId } from 'react'

import { matchesHref } from '@/lib/match-url'

interface Props {
  brands: Array<{ id: string; name: string; count: number }>
  active: string | null
  /** Page path without a query. */
  basePath: string
  /** Whether "Only paints I own" is on. Kept when the brand changes. */
  own: boolean
  /** The type filter in use. Kept when the brand changes. */
  kind?: string | null
  /** Matches across all brands, for the "All brands" option. */
  total: number
}

/**
 * Brand filter for the match list. Choosing a brand reloads the matches for it.
 * It is a plain GET form underneath, so it also works before JavaScript loads (with the button).
 */
export function BrandSelect({ brands, active, basePath, own, kind = null, total }: Props) {
  const router = useRouter()
  const id = useId()
  if (brands.length < 2) return null

  return (
    <form action={basePath} method="get" className="flex items-center gap-3">
      {own && <input type="hidden" name="own" value="1" />}
      {kind && <input type="hidden" name="kind" value={kind} />}
      <label htmlFor={id} className="sr-only">
        Filter by brand
      </label>
      <select
        id={id}
        name="brand"
        defaultValue={active ?? ''}
        onChange={(e) => router.push(matchesHref(basePath, { brand: e.target.value || null, own, kind }), { scroll: false })}
        className="field-sizing-content cursor-pointer rounded-md bg-transparent py-1 pr-7 pl-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:bg-neutral-950 dark:focus-visible:outline-white"
      >
        <option value="">All brands ({total})</option>
        {brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name} ({b.count})
          </option>
        ))}
      </select>
      {/* Only needed without JavaScript. */}
      <noscript>
        <button type="submit" className="rounded-full border border-neutral-300 px-3 py-1.5 text-sm">
          Show
        </button>
      </noscript>
    </form>
  )
}
