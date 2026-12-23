import type { Metadata } from 'next'
import Link from 'next/link'

import { BUTTON } from '@/components/button-styles'
import { Page } from '@/components/Page'
import { NewProjectButton } from '@/components/ProjectControls'
import { SwatchStrip } from '@/components/SwatchStrip'
import { requireAccount } from '@/lib/auth-helpers'
import { PROJECTS_MAX } from '@/lib/validations/palette'
import { listProjects } from '@/server/queries/projects'

export const metadata: Metadata = { title: 'Projects' }

/** The account's projects, newest change first. Private: only the owner sees them. */
export default async function ProjectsPage() {
  const account = await requireAccount()
  const projects = await listProjects(account.id)

  return (
    <Page>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Projects</h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Your saved palettes. Only you can see them.</p>

      {projects.length === 0 ? (
        <div className="mt-10 rounded-3xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700">
          <p className="font-medium">No projects yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">
            Make a palette in the generator and save it, or add paints to a palette from any paint page.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <NewProjectButton />
            <Link href="/palette" className={BUTTON}>
              Open the palette generator
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                href={`/projects/${p.id}`}
                className="group flex h-full flex-col rounded-xl transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:border-neutral-800 dark:hover:border-neutral-600 dark:focus-visible:outline-white"
              >
                {/* The first palette only, full height, as on /explore. */}
                {p.palettes[0] ? (
                  <SwatchStrip hexes={p.palettes[0].colours.map((c) => c.hex)} className="h-[5.25rem]" />
                ) : (
                  <div className="h-[5.25rem] rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700" />
                )}
                <span className="mt-3 truncate font-semibold">{p.name}</span>
                <span className="text-sm text-neutral-600 dark:text-neutral-400">
                  {p.palettes.length === 0 ? 'No palettes yet' : `${p.palettes.length} ${p.palettes.length === 1 ? 'palette' : 'palettes'}`}
                </span>
              </Link>
            </li>
          ))}
          {projects.length < PROJECTS_MAX && (
            <li>
              <NewProjectButton variant="card" />
            </li>
          )}
        </ul>
      )}
    </Page>
  )
}
