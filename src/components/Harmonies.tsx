import Link from 'next/link'

import { PaintSymbols } from '@/components/PaintSymbols'
import type { Harmony } from '@/lib/colour/harmony'
import type { SearchablePaint } from '@/lib/search'

interface Props {
  /** Null for a near-grey, which has no clear hue. */
  harmonies: Harmony<SearchablePaint>[] | null
  /** The starting colour, shown first in each strip. */
  baseHex: string
  baseLabel: string
}

/**
 * Colour harmonies of a paint or colour, each shown as real paints. Always open, with no
 * visible title (screen readers get one); it follows the matches on every screen size.
 * Each card has its name (the harmony's description is a tooltip, and is read out by screen
 * readers), a strip of swatches, and the paints listed with how far each is from the ideal.
 */
export function Harmonies({ harmonies, baseHex, baseLabel }: Props) {
  return (
    <section aria-labelledby="harmonies-title" className="px-4 md:px-10 md:pb-16 lg:px-12">
      <h2 id="harmonies-title" className="sr-only">
        Colour harmonies
      </h2>

      {harmonies === null ? (
        <p className="text-neutral-600 dark:text-neutral-400">
          This colour is close to grey, so it has no clear place on the colour wheel and no harmonies.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          {harmonies.map((h) => (
            <li key={h.id} className="rounded-2xl border border-neutral-200 p-4 dark:border-neutral-800">
              <h3 className="w-fit cursor-help font-semibold" title={h.description}>
                {h.name}
                <span className="sr-only">. {h.description}</span>
              </h3>
              <div className="mt-3 flex h-14 overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
                <span className="flex-1" style={{ backgroundColor: baseHex }} title={baseLabel} />
                {h.picks.map((pick) => {
                  const label = `${pick.paint.name}, ${[pick.paint.brandName, pick.paint.code].filter(Boolean).join(' ')}. ${pick.distance.toFixed(1)} off the ideal colour`
                  return (
                    <Link
                      key={pick.paint.id}
                      href={`/paints/${pick.paint.id}`}
                      className="flex-1 transition-[filter] hover:brightness-110 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
                      style={{ backgroundColor: pick.paint.hex }}
                      title={label}
                      aria-label={label}
                    />
                  )
                })}
              </div>

              <ul className="mt-3 space-y-2">
                {h.picks.map((pick) => (
                  <li key={pick.paint.id}>
                    <Link
                      href={`/paints/${pick.paint.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1 text-sm hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
                    >
                      <span
                        className="size-6 shrink-0 rounded-md border border-neutral-200 dark:border-neutral-700"
                        style={{ backgroundColor: pick.paint.hex }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span className="truncate">{pick.paint.name}</span>
                          <PaintSymbols type={pick.paint.type} finish={pick.paint.finish} size="size-3.5" />
                        </span>
                        <span className="block truncate text-neutral-600 dark:text-neutral-400">
                          {[pick.paint.brandName, pick.paint.code].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-neutral-500" title="Difference from the ideal colour">
                        {pick.distance.toFixed(1)} off
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
