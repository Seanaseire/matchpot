import 'server-only'

import { cache } from 'react'

import { EXPLORE_PAGE_SIZE } from '@/lib/community'
import { db } from '@/lib/db'
import { escapeLike } from '@/lib/escape-like'
import { getCatalogue } from '@/server/queries/paints'
import { resolvePalette, type SavedPalette } from '@/server/queries/projects'

/** Reads for community projects. Only public, unhidden projects are shown, except to their owner. */

const LISTED = { isPublic: true, hiddenAt: null } as const

export interface ExploreCard {
  slug: string
  name: string
  owner: string
  paletteCount: number
  /** Colours of the first palette, for the card. Empty when the project has none. */
  strip: string[]
}

/** One page of public projects, newest first, optionally searched by name. */
export async function listPublicProjects({ q, page }: { q: string; page: number }) {
  const where = { ...LISTED, ...(q ? { name: { contains: escapeLike(q), mode: 'insensitive' as const } } : {}) }
  const [rows, total, catalogue] = await Promise.all([
    db.project.findMany({
      where,
      orderBy: { publishedAt: 'desc' },
      skip: (page - 1) * EXPLORE_PAGE_SIZE,
      take: EXPLORE_PAGE_SIZE,
      select: {
        slug: true,
        name: true,
        // a bare relation select returns every column of the owner; only username is read from it, so the result is the same.
        user: { select: { username: true } },
        _count: { select: { palettes: true } },
        palettes: { orderBy: { createdAt: 'asc' }, take: 1, select: { paintIds: true } },
      },
    }),
    db.project.count({ where }),
    getCatalogue(),
  ])
  const cards: ExploreCard[] = rows.map((r) => ({
    slug: r.slug!,
    name: r.name,
    owner: r.user.username ?? 'someone',
    paletteCount: r._count.palettes,
    strip: r.palettes.flatMap((p) => p.paintIds).flatMap((id) => catalogue.byId.get(id)?.hex ?? []),
  }))
  return { cards, total, pages: Math.max(1, Math.ceil(total / EXPLORE_PAGE_SIZE)) }
}

export interface PublicProject {
  id: string
  slug: string
  name: string
  /** The owner's description, or null. */
  description: string | null
  owner: string
  isOwner: boolean
  /** True when the viewer is the owner and the project is not (or no longer) public. */
  preview: boolean
  hidden: boolean
  palettes: SavedPalette[]
}

/**
 * A project by its share address. Anyone can see it while it is public and not hidden; its
 * owner can always see it (as a preview). Notes are left out unless the owner shows them.
 *
 * Wrapped in `cache` because the page and its `generateMetadata` both ask for the same project,
 * and without it that is two identical reads per view. Both pass the same arguments, so one
 * read serves both (as with getSession in src/lib/auth-helpers.ts).
 */
export const getPublicProject = cache(async function getPublicProject(
  slug: string,
  viewerId: string | null,
): Promise<PublicProject | null> {
  const [row, catalogue] = await Promise.all([
    db.project.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        userId: true,
        isPublic: true,
        hiddenAt: true,
        showNotes: true,
        // a bare relation select returns every column of the owner; only username is read from it, so the result is the same.
        user: { select: { username: true } },
        palettes: { orderBy: { createdAt: 'asc' }, select: { id: true, name: true, harmony: true, paintIds: true, notes: true } },
      },
    }),
    getCatalogue(),
  ])
  if (!row) return null
  const isOwner = viewerId === row.userId
  const listed = row.isPublic && !row.hiddenAt
  if (!listed && !isOwner) return null
  return {
    id: row.id,
    slug: row.slug!,
    name: row.name,
    description: row.description,
    owner: row.user.username ?? 'someone',
    isOwner,
    preview: !listed,
    hidden: Boolean(row.hiddenAt),
    palettes: row.palettes.map((p) => {
      const palette = resolvePalette(catalogue, p)
      return row.showNotes ? palette : { ...palette, notes: {} }
    }),
  }
})

/** A project's sharing settings, for its owner's page. */
export async function getSharing(userId: string, projectId: string) {
  return db.project.findFirst({
    where: { id: projectId, userId },
    select: { isPublic: true, showNotes: true, slug: true, hiddenAt: true },
  })
}
