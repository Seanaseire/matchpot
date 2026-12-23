import type { Metadata } from 'next'

import { PaletteBoard } from '@/components/PaletteBoard'
import type { Saver } from '@/components/SavePaletteButton'
import { SiteHeader } from '@/components/SiteHeader'
import { getSession } from '@/lib/auth-helpers'
import { buildPalette, readPaletteQuery, shownPalette } from '@/server/palette'
import { getCatalogue } from '@/server/queries/paints'
import { ownedForSession } from '@/server/queries/collection'
import { getOwnedPalette, listPickerProjects } from '@/server/queries/projects'

export const metadata: Metadata = { title: 'Palette generator' }

interface Props {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

/**
 * Palette generator. Plain /palette shows a new random palette. A shared link (p=...) shows
 * that palette, and from= or hex= starts from a paint or colour. After that, generating and
 * locking happen on the page, and the Link button holds the URL to share.
 * See src/lib/palette-url.ts for the URL format.
 */
export default async function PalettePage({ searchParams }: Props) {
  const [params, catalogue, session] = await Promise.all([searchParams, getCatalogue(), getSession()])
  const q = readPaletteQuery(catalogue, params)
  // The collection and the project list both need only the session, so they go together.
  const full = Boolean(session?.user?.id && session.user.username)
  const [owned, projects] = await Promise.all([
    ownedForSession(session),
    full ? listPickerProjects(session!.user.id!) : null,
  ])
  const palette =
    q.paints.length > 0 && q.gen === undefined ? shownPalette(catalogue, q) : buildPalette(catalogue, q, owned)

  const saver: Saver = !session?.user?.id
    ? { kind: 'guest' }
    : !session.user.username
      ? { kind: 'incomplete' }
      : {
          kind: 'account',
          projects: (projects ?? []).map(({ id, name }) => ({ id, name })),
          // Opened from a saved palette: Save overwrites it. Someone else's id is ignored.
          // Needs the built palette, so it cannot go with the reads above.
          editing: q.saved && palette ? await getOwnedPalette(session.user.id, q.saved) : null,
          // From a project page: Save picks that project. Unknown ids fall back to the newest.
          projectId: typeof params.project === 'string' ? params.project : null,
        }

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex w-full flex-1 flex-col">
        <h1 className="sr-only">Palette generator</h1>
        <PaletteBoard
          initial={palette}
          harmony={q.harmony}
          brands={q.brands}
          excludeBrands={q.excludeBrands}
          allBrands={catalogue.brands}
          saver={saver}
          own={Boolean(q.own && owned)}
        />
      </main>
    </div>
  )
}
