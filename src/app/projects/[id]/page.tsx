import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { BUTTON } from '@/components/button-styles'
import { CollectionCheckButton, CollectionCheckProvider, CollectionCheckSummary } from '@/components/CollectionCheck'
import { NewPaletteButton } from '@/components/NewPaletteButton'
import { Page } from '@/components/Page'
import { ProjectControls } from '@/components/ProjectControls'
import { ProjectDescription } from '@/components/ProjectDescription'
import { SavedPaletteCard } from '@/components/SavedPaletteCard'
import { ShareControls } from '@/components/ShareControls'
import { requireAccount } from '@/lib/auth-helpers'
import { PALETTES_PER_PROJECT_MAX } from '@/lib/validations/palette'
import { collectionCheck } from '@/server/queries/collection'
import { getSharing } from '@/server/queries/community'
import { getProject } from '@/server/queries/projects'

interface Props {
  params: Promise<{ id: string }>
}

export const metadata: Metadata = { title: 'Project' }

/** One project and its palettes. Another account's project is "not found". */
export default async function ProjectPage({ params }: Props) {
  const [{ id }, account] = await Promise.all([params, requireAccount()])
  const [project, sharing] = await Promise.all([getProject(account.id, id), getSharing(account.id, id)])
  if (!project) notFound()
  const check = await collectionCheck(account.id, project.palettes.flatMap((p) => p.colours.map((c) => c.id)))

  return (
    <Page>
      <Link href="/projects" className="text-sm text-neutral-600 hover:underline dark:text-neutral-400">
        <span aria-hidden="true">← </span>Projects
      </Link>
      <CollectionCheckProvider check={check}>
        <ProjectControls
          id={project.id}
          name={project.name}
          paletteCount={project.palettes.length}
          actions={<CollectionCheckButton />}
        />
        <ProjectDescription id={project.id} initial={project.description ?? null} />
        {sharing && (
          <ShareControls
            id={project.id}
            initial={{ isPublic: sharing.isPublic, showNotes: sharing.showNotes, slug: sharing.slug, hidden: Boolean(sharing.hiddenAt) }}
          />
        )}
        <div className="mt-3 empty:hidden md:hidden">
          <CollectionCheckButton />
        </div>
        <CollectionCheckSummary className="mt-3" />

        {project.palettes.length > 0 && (
          <div className="mt-6 space-y-4">
            {project.palettes.map((p) => (
              <SavedPaletteCard key={p.id} palette={p} />
            ))}
          </div>
        )}
      </CollectionCheckProvider>

      {/* Under the palettes, or in place of them when there are none. */}
      {project.palettes.length < PALETTES_PER_PROJECT_MAX ? (
        <div
          className={`rounded-3xl border border-dashed border-neutral-300 text-center dark:border-neutral-700 ${
            project.palettes.length === 0 ? 'mt-8 p-10' : 'mt-4 p-6'
          }`}
        >
          {project.palettes.length === 0 && (
            <>
              <p className="font-medium">No palettes yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">
                Pick paints for one, make one in the palette generator, or use &ldquo;Add to palette&rdquo; on a paint
                page.
              </p>
            </>
          )}
          <div className={`flex flex-wrap items-center justify-center gap-2 ${project.palettes.length === 0 ? 'mt-5' : ''}`}>
            <NewPaletteButton projectId={project.id} projectName={project.name} />
            <Link href={`/palette?project=${project.id}`} className={BUTTON}>
              Open the palette generator
            </Link>
          </div>
        </div>
      ) : (
        <p className="mt-4 text-center text-sm text-neutral-600 dark:text-neutral-400">
          This project is full ({PALETTES_PER_PROJECT_MAX} palettes).
        </p>
      )}
    </Page>
  )
}
