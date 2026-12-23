import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { CopyProjectButton, ReportButton } from '@/components/CommunityActions'
import { CollectionCheckButton, CollectionCheckProvider, CollectionCheckSummary } from '@/components/CollectionCheck'
import { Page } from '@/components/Page'
import { PublicPalette } from '@/components/PublicPalette'
import { getSession } from '@/lib/auth-helpers'
import { getPublicProject } from '@/server/queries/community'
import { collectionCheck } from '@/server/queries/collection'

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const session = await getSession()
  const project = await getPublicProject(slug, session?.user?.id ?? null)
  return project ? { title: `${project.name} by ${project.owner}` } : { title: 'Project not found' }
}

/** A shared project: anyone can view it while it is public. Its owner sees it as a preview. */
export default async function PublicProjectPage({ params }: Props) {
  const [{ slug }, session] = await Promise.all([params, getSession()])
  const project = await getPublicProject(slug, session?.user?.id ?? null)
  if (!project) notFound()

  const viewer = !session?.user?.id ? 'guest' : session.user.username ? 'account' : 'incomplete'
  // "Check my paints" needs a full account, since the collection belongs to one.
  const check =
    viewer === 'account' && session?.user?.id
      ? await collectionCheck(session.user.id, project.palettes.flatMap((p) => p.colours.map((c) => c.id)))
      : null

  return (
    <Page>
      <Link href="/explore" className="text-sm text-neutral-600 hover:underline dark:text-neutral-400">
        <span aria-hidden="true">← </span>Explore
      </Link>
      {project.preview && (
        <p role="status" className="mt-3 border-l-2 border-neutral-900 pl-3 text-sm text-neutral-700 dark:border-neutral-100 dark:text-neutral-300">
          {project.hidden
            ? 'A moderator hid this project, so only you can see it.'
            : 'This project is private, so only you can see this page. Make it public from the project to share it.'}
        </p>
      )}
      <CollectionCheckProvider check={check}>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight break-words md:text-4xl">{project.name}</h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              By <span className="font-medium text-neutral-900 dark:text-neutral-100">{project.owner}</span> ·{' '}
              {project.palettes.length} {project.palettes.length === 1 ? 'palette' : 'palettes'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {project.isOwner ? (
              <>
                <CollectionCheckButton />
                <Link href={`/projects/${project.id}`} className="text-sm font-semibold underline underline-offset-4 hover:no-underline">
                  Edit your project
                </Link>
              </>
            ) : (
              <>
                {!project.preview && <ReportButton slug={project.slug} viewer={viewer} />}
                <CollectionCheckButton />
                <CopyProjectButton slug={project.slug} viewer={viewer} />
              </>
            )}
          </div>
        </div>
        {project.description && (
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed break-words whitespace-pre-line text-neutral-700 dark:text-neutral-300">{project.description}</p>
        )}
        <CollectionCheckSummary className="mt-3" />

        {project.palettes.length === 0 ? (
          <p className="mt-8 text-sm text-neutral-600 dark:text-neutral-400">This project has no palettes yet.</p>
        ) : (
          <div className="mt-8 space-y-8">
            {project.palettes.map((p) => (
              <PublicPalette key={p.id} palette={p} />
            ))}
          </div>
        )}
      </CollectionCheckProvider>
    </Page>
  )
}
