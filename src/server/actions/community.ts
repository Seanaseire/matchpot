'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'

import { auth } from '@/lib/auth'
import { projectSlug, reportSchema, slugTag, visibilitySchema } from '@/lib/community'
import { OPEN_REPORTS_MAX } from '@/lib/report-limits'
import { db } from '@/lib/db'
import { readNotes } from '@/lib/palette-notes'
import { NAME_MAX, PROJECTS_MAX } from '@/lib/validations/palette'
import type { ActionResult } from '@/server/actions/user'
import { lockAccount } from '@/server/db-locks'
import { currentClientAddress, RATE_LIMITS, rateLimitMessage, takeRateLimits } from '@/server/rate-limit'

/**
 * Sharing projects. As with every action: a full account from the session, Zod on the input,
 * and only the caller's own rows are changed. Copying and reporting read someone else's
 * project, but only while it is public.
 */

const NOT_LOGGED_IN = 'You need to be logged in with a username to do that.'
const NOT_FOUND = 'That project could not be found. It may be private now.'

async function accountId(): Promise<string | null> {
  const session = await auth()
  return session?.user.id && session.user.username ? session.user.id : null
}

const first = (e: { issues: Array<{ message: string }> }) => e.issues[0]!.message

/** Makes a project public or private, and sets whether its notes show. */
export async function setProjectVisibility(input: {
  id: string
  isPublic: boolean
  showNotes: boolean
}): Promise<ActionResult<{ slug: string | null }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = visibilitySchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: first(parsed.error) }

  const project = await db.project.findFirst({
    where: { id: parsed.data.id, userId },
    select: { name: true, slug: true, publishedAt: true, hiddenAt: true },
  })
  if (!project) return { ok: false, error: 'That project could not be found.' }
  if (parsed.data.isPublic && project.hiddenAt) {
    return { ok: false, error: 'A moderator hid this project, so it cannot be made public again.' }
  }

  // The address is made once and kept, so links shared earlier keep working.
  let slug = project.slug
  for (let attempt = 0; !slug && parsed.data.isPublic; attempt++) {
    const candidate = projectSlug(project.name, slugTag())
    try {
      await db.project.update({ where: { id: parsed.data.id }, data: { slug: candidate } })
      slug = candidate
    } catch (error) {
      const clash = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
      if (!clash || attempt >= 4) throw error
    }
  }

  await db.project.update({
    where: { id: parsed.data.id },
    data: {
      isPublic: parsed.data.isPublic,
      showNotes: parsed.data.showNotes,
      ...(parsed.data.isPublic && !project.publishedAt ? { publishedAt: new Date() } : {}),
    },
  })
  revalidatePath(`/projects/${parsed.data.id}`)
  revalidatePath('/explore')
  if (slug) revalidatePath(`/p/${slug}`)
  return { ok: true, data: { slug } }
}

/** Saves a copy of someone's public project into the caller's projects. */
export async function copyProject(input: { slug: string }): Promise<ActionResult<{ id: string }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  if (typeof input?.slug !== 'string' || input.slug.length > 80) return { ok: false, error: NOT_FOUND }

  const result = await db.$transaction(async (tx) => {
    await lockAccount(tx, userId)
    const source = await tx.project.findFirst({
      where: { slug: input.slug, isPublic: true, hiddenAt: null },
      select: {
        userId: true,
        name: true,
        description: true,
        showNotes: true,
        // a bare relation select returns every column of the owner; only username is read from it, so an unrestricted select returns the same result.
        user: { select: { username: true } },
        palettes: { orderBy: { createdAt: 'asc' }, select: { name: true, paintIds: true, harmony: true, notes: true } },
      },
    })
    if (!source) return { ok: false as const, error: NOT_FOUND }
    if (source.userId === userId) return { ok: false as const, error: 'This is already one of your projects.' }
    if ((await tx.project.count({ where: { userId } })) >= PROJECTS_MAX) {
      return { ok: false as const, error: `You can have at most ${PROJECTS_MAX} projects.` }
    }

    const name = `${source.name} (from ${source.user.username ?? 'the community'})`.slice(0, NAME_MAX)
    const copy = await tx.project.create({
      data: {
        userId,
        name,
        description: source.description,
        palettes: {
          create: source.palettes.map((p, i) => ({
            name: p.name,
            paintIds: p.paintIds,
            harmony: p.harmony,
            // Notes come along only if the owner shows them publicly.
            notes: source.showNotes ? readNotes(p.notes, p.paintIds) : {},
            // Keep the order: createdAt sorts the palettes.
            createdAt: new Date(Date.now() + i),
          })),
        },
      },
      select: { id: true },
    })
    return { ok: true as const, id: copy.id }
  })
  if (!result.ok) return result
  revalidatePath('/projects')
  return { ok: true, data: { id: result.id } }
}

/** Reports a public project to the moderators. */
export async function reportProject(input: { slug: string; reason: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = reportSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: first(parsed.error) }

  const accountRule = RATE_LIMITS.reportAccount
  const ipRule = RATE_LIMITS.reportIp
  const limited = await takeRateLimits([
    { scope: 'report-project:account', identity: userId, ...accountRule },
    { scope: 'report-project:ip', identity: await currentClientAddress(), ...ipRule },
  ])
  if (!limited.allowed) return { ok: false, error: rateLimitMessage(limited) }

  let result: { ok: true; created: boolean } | { ok: false; error: string }
  try {
    result = await db.$transaction(async (tx) => {
      // Serialise all report writes from one account, so the open-report cap cannot be raced.
      await lockAccount(tx, userId)
      const project = await tx.project.findFirst({
        where: { slug: parsed.data.slug, isPublic: true, hiddenAt: null },
        select: { id: true, userId: true },
      })
      if (!project) return { ok: false as const, error: NOT_FOUND }
      if (project.userId === userId) return { ok: false as const, error: 'You cannot report your own project.' }

      const duplicate = await tx.report.findFirst({ where: { projectId: project.id, reporterId: userId, status: 'OPEN' }, select: { id: true } })
      if (duplicate) return { ok: true as const, created: false }
      const [projectReports, paintReports] = await Promise.all([
        tx.report.count({ where: { reporterId: userId, status: 'OPEN' } }),
        tx.paintReport.count({ where: { reporterId: userId, status: 'OPEN' } }),
      ])
      if (projectReports + paintReports >= OPEN_REPORTS_MAX) {
        return { ok: false as const, error: `You can have at most ${OPEN_REPORTS_MAX} reports waiting for review.` }
      }
      await tx.report.create({ data: { projectId: project.id, reporterId: userId, reason: parsed.data.reason } })
      return { ok: true as const, created: true }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return { ok: true, data: undefined }
    throw error
  }
  if (!result.ok) return result
  if (result.created) revalidatePath('/admin')
  return { ok: true, data: undefined }
}
