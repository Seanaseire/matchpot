import type { Metadata } from 'next'
import Link from 'next/link'

import { Page } from '@/components/Page'
import { SwatchStrip } from '@/components/SwatchStrip'
import { listPublicProjects } from '@/server/queries/community'

export const metadata: Metadata = { title: 'Explore projects' }

interface Props {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>
}

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '')

/** Public projects from the community, newest first, with a search by name. */
export default async function ExplorePage({ searchParams }: Props) {
  const params = await searchParams
  const q = one(params.q).trim().slice(0, 60)
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(params.page), 10) || 1))
  const { cards, total, pages } = await listPublicProjects({ q, page })
  const href = (p: number) => `/explore?${new URLSearchParams({ ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) })}`

  return (
    <Page>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Explore</h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Projects the community has shared.</p>

      <form action="/explore" method="get" role="search" className="mt-6 max-w-sm">
        <label htmlFor="explore-q" className="sr-only">
          Search projects
        </label>
        <input
          id="explore-q"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={60}
          placeholder="Search projects by name"
          className="w-full border-b border-neutral-300 bg-transparent py-2 text-base outline-none placeholder:text-neutral-500 focus:border-neutral-900 sm:text-sm dark:border-neutral-700 dark:focus:border-neutral-100"
        />
      </form>

      {cards.length === 0 ? (
        <p className="mt-10 text-sm text-neutral-600 dark:text-neutral-400">
          {q ? `No public projects match “${q}”.` : 'No one has shared a project yet. Make one of yours public from its page.'}
        </p>
      ) : (
        <>
          <p className="mt-6 text-sm text-neutral-500">
            {total} {total === 1 ? 'project' : 'projects'}
            {q && ` matching “${q}”`}
          </p>
          <ul className="mt-3 grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/p/${c.slug}`}
                  className="group flex h-full flex-col rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white"
                >
                  {c.strip.length === 0 ? (
                    <div className="h-[5.25rem] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700" />
                  ) : (
                    <SwatchStrip hexes={c.strip} className="h-[5.25rem]" />
                  )}
                  <span className="mt-3 truncate font-semibold group-hover:underline">{c.name}</span>
                  <span className="text-sm text-neutral-600 dark:text-neutral-400">
                    {c.owner} · {c.paletteCount} {c.paletteCount === 1 ? 'palette' : 'palettes'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav aria-label="Pages" className="mt-10 flex items-center gap-4 text-sm">
              {page > 1 && (
                <Link href={href(page - 1)} className="font-semibold underline underline-offset-4">
                  Newer
                </Link>
              )}
              <span className="text-neutral-500">
                Page {page} of {pages}
              </span>
              {page < pages && (
                <Link href={href(page + 1)} className="font-semibold underline underline-offset-4">
                  Older
                </Link>
              )}
            </nav>
          )}
        </>
      )}
    </Page>
  )
}
