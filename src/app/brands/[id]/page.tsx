import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { connection } from 'next/server'

import { Page } from '@/components/Page'
import { PaintSymbols } from '@/components/PaintSymbols'
import { brandSections, brandsOf } from '@/lib/brands'
import { TRANSPARENT_TYPES } from '@/lib/colour/match'
import { getCatalogue } from '@/server/queries/paints'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ all?: string }>
}

/**
 * Colours shown per range before "Show all". The big brands run to several hundred a range
 * (Vallejo has 1,249 colours), and sending every one costs about half a megabyte of HTML for a
 * page most people use to find one range. 12 fills whole rows at every width but `lg` (2, 3, 4
 * and 6 columns).
 */
const PREVIEW_PER_RANGE = 12

// `cache` because generateMetadata and the page both ask for the same brand on one request.
const brandFor = cache(async function brandFor(id: string) {
  // Read per request, so a reseeded or extended catalogue shows at once.
  await connection()
  const { paints } = await getCatalogue()
  const brand = brandsOf(paints).find((b) => b.id === id)
  return brand && { brand, paints: paints.filter((p) => p.brand === id) }
})

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const found = await brandFor((await params).id)
  return { title: found ? `${found.brand.name} paints` : 'Brand not found' }
}

/** Every colour of one brand, by range. Reached from the brand suggestions in the search box. */
export default async function BrandPage({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams])
  const found = await brandFor(id)
  if (!found) notFound()
  const { brand, paints } = found
  const sections = brandSections(paints)
  const showAll = query.all === '1'

  return (
    <Page>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{brand.name}</h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        {brand.count} {brand.count === 1 ? 'colour' : 'colours'}
        {sections.length > 1 && `, ${sections.length} ranges`}
      </p>
      {showAll && sections.some((s) => s.paints.length > PREVIEW_PER_RANGE) && (
        <p className="mt-1">
          <Link
            href={`/brands/${brand.id}`}
            prefetch={false}
            className="rounded text-sm text-neutral-600 underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:text-neutral-400 dark:focus-visible:outline-white"
          >
            Show fewer
          </Link>
        </p>
      )}

      {sections.length > 1 && (
        <nav aria-label="Ranges" className="mt-4">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {sections.map((s, i) => (
              <li key={s.range ?? 'none'}>
                <a href={`#range-${i}`} className="rounded text-neutral-600 underline-offset-4 hover:text-neutral-900 hover:underline focus-visible:outline-2 focus-visible:outline-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100 dark:focus-visible:outline-white">
                  {s.range ?? 'Other'}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {sections.map((s, i) => {
        // Only the preview is sent unless "Show all" was followed, so the first load of a big
        // brand stays small. The link comes back to this range by its anchor.
        const shown = showAll ? s.paints : s.paints.slice(0, PREVIEW_PER_RANGE)
        const hidden = s.paints.length - shown.length
        return (
          <section key={s.range ?? 'none'} aria-labelledby={`range-${i}`} className="mt-10">
            <h2 id={`range-${i}`} className="scroll-mt-20 text-lg font-semibold">
              {s.range ?? 'Other'} <span className="text-sm font-normal text-neutral-500">{s.paints.length}</span>
            </h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {shown.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/paints/${p.id}`}
                    prefetch={false}
                    className="group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white"
                  >
                    <span
                      aria-hidden="true"
                      className="block h-16 rounded-lg ring-1 ring-black/5 dark:ring-white/10"
                      style={p.type && TRANSPARENT_TYPES.has(p.type) ? { backgroundImage: `linear-gradient(to right, #ffffff, ${p.hex})` } : { backgroundColor: p.hex }}
                    />
                    <span className="mt-1.5 flex items-center gap-1.5 text-sm font-medium group-hover:underline">
                      <span className="truncate">{p.name}</span>
                      <PaintSymbols type={p.type} finish={p.finish} />
                    </span>
                    <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">{[p.code, p.hex].filter(Boolean).join(' · ')}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {hidden > 0 && (
              <p className="mt-4">
                <Link
                  href={`/brands/${brand.id}?all=1#range-${i}`}
                  prefetch={false}
                  className="rounded text-sm font-semibold text-neutral-900 underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:text-neutral-100 dark:focus-visible:outline-white"
                >
                  Show all {s.paints.length} {s.range ?? 'other'} colours
                </Link>
              </p>
            )}
          </section>
        )
      })}
    </Page>
  )
}
