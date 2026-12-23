import Link from 'next/link'
import { connection } from 'next/server'

import { PaintGrid } from '@/components/PaintGrid'
import { SearchBox } from '@/components/SearchBox'
import { SiteHeader } from '@/components/SiteHeader'
import { randomSeed } from '@/lib/gradient'
import { pickRandom } from '@/lib/search'
import { getCatalogue } from '@/server/queries/paints'

// Paints sent to the browser to build the gradient from. A 4K screen needs about 550 tiles; a
// bigger pool lets each tile land closer to its gradient colour.
const POOL_SIZE = 1200

/**
 * Home page, design C "Quiet". Phones and desktop share the headline, the large underlined
 * search and the paint grid: under the search on phones (small tiles, no names), filling the
 * right of the page on desktop.
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams
  // Render per request, so each reload gets a new random set of paints.
  await connection()
  const { paints } = await getCatalogue()
  const pool = pickRandom(paints, POOL_SIZE).map(({ id, name, brandName, hex }) => ({ id, name, brandName, hex }))
  // New gradient settings and paint choices on every reload.
  const seed = randomSeed()

  return (
    <main className="relative flex min-h-dvh flex-col md:h-dvh md:overflow-hidden">
      <h1 className="sr-only">Matchpot: find matching model paints</h1>
      <SiteHeader variant="overlay" />

      <div className="flex flex-1 flex-col md:min-h-0 md:flex-row">
        <section className="flex flex-col px-4 pt-8 pb-6 md:w-[42%] md:shrink-0 md:justify-center md:px-12 md:py-0 lg:px-16">
          {deleted === '1' && (
            <p role="status" className="mb-6 max-w-sm border-l-2 border-neutral-900 pl-3 text-sm text-neutral-700 dark:border-neutral-100 dark:text-neutral-300">
              Your account and everything in it have been deleted.
            </p>
          )}
          <p aria-hidden="true" className="text-4xl leading-[1.05] font-bold tracking-tight md:text-5xl lg:text-6xl">
            Same colour.
            <br />
            Any brand.
          </p>
          <div className="mt-8 max-w-lg md:mt-10">
            <SearchBox size="hero" autoFocus />
          </div>
          <p className="mt-4 text-sm text-neutral-600 md:mt-5 dark:text-neutral-400">
            Or{' '}
            <Link href="/palette" className="font-semibold text-neutral-900 underline underline-offset-4 hover:no-underline dark:text-neutral-100">
              make a palette
            </Link>
          </p>
        </section>

        {/*
          One grid for both widths. It used to be rendered twice, once per width, which sent the
          pool to the browser twice and arranged it twice. Phones put it under the search and
          desktop fills the rest of the row; min-h-64 keeps it on screen on a phone.
        */}
        <div className="relative min-h-64 flex-1 md:min-h-0 md:min-w-0">
          <PaintGrid pool={pool} seed={seed} />
        </div>
      </div>
    </main>
  )
}
