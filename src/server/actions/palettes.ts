'use server'

import type { Prisma } from '@prisma/client'

import { revalidatePath } from 'next/cache'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { readNotes, withNote } from '@/lib/palette-notes'
import {
  addPaintSchema,
  descriptionSchema,
  idSchema,
  PALETTES_PER_PROJECT_MAX,
  projectNameSchema,
  PROJECTS_MAX,
  renamePaletteSchema,
  renameProjectSchema,
  SAVED_MAX,
  savePaletteSchema,
  setNoteSchema,
  setPaintsSchema,
  type AddPaintInput,
  type SavePaletteInput,
  type UpdatePaletteInput,
  updatePaletteSchema,
} from '@/lib/validations/palette'
import type { ActionResult } from '@/server/actions/user'
import { lockAccount } from '@/server/db-locks'
import { complementOf } from '@/server/palette'
import { getCatalogue } from '@/server/queries/paints'

/**
 * Projects and saved palettes. Each action, in order: reads the session and refuses without a
 * full account, validates the input with Zod, and checks the caller owns what it touches. The
 * owner always comes from the session. Someone else's project or palette is reported as not
 * found, so its existence is not given away.
 */

const NOT_LOGGED_IN = 'You need to be logged in with a username to do that.'
const NOT_FOUND = 'That could not be found. It may have been deleted.'

async function accountId(): Promise<string | null> {
  const session = await auth()
  return session?.user.id && session.user.username ? session.user.id : null
}

function firstError(error: { issues: Array<{ message: string }> }): string {
  return error.issues[0]!.message
}

async function allPaintsExist(ids: string[]): Promise<boolean> {
  const catalogue = await getCatalogue()
  return ids.every((id) => catalogue.byId.has(id))
}

function refresh(projectId?: string) {
  revalidatePath('/projects')
  if (projectId) revalidatePath(`/projects/${projectId}`)
}

/** An existing project the user owns, or a new one. Checks the project limit. */
async function resolveProject(
  tx: Prisma.TransactionClient,
  userId: string,
  to: { projectId: string } | { newProjectName: string },
): Promise<ActionResult<{ id: string; name: string }>> {
  if ('projectId' in to) {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Project" WHERE "id" = ${to.projectId} AND "userId" = ${userId} FOR UPDATE
    `
    if (locked.length === 0) return { ok: false, error: NOT_FOUND }
    const project = await tx.project.findUniqueOrThrow({ where: { id: to.projectId }, select: { id: true, name: true, _count: { select: { palettes: true } } } })
    if (project._count.palettes >= PALETTES_PER_PROJECT_MAX) {
      return { ok: false, error: `A project can hold at most ${PALETTES_PER_PROJECT_MAX} palettes.` }
    }
    return { ok: true, data: { id: project.id, name: project.name } }
  }
  await lockAccount(tx, userId)
  const count = await tx.project.count({ where: { userId } })
  if (count >= PROJECTS_MAX) return { ok: false, error: `You can have at most ${PROJECTS_MAX} projects.` }
  const project = await tx.project.create({ data: { userId, name: to.newProjectName }, select: { id: true, name: true } })
  return { ok: true, data: project }
}

/**
 * Bumps the project's `updatedAt`, so /projects orders by the last change to anything in it.
 *
 * It goes in the same transaction as the palette write: a palette saved but its project left
 * stale would put the project in the wrong place in the list. On an update that is a nested
 * write (`project: touchParent()`); a create or a delete cannot nest a parent update, so those
 * use `db.$transaction` with `touchProjectOp`.
 *
 * Both build the date when they are called, not when this module loads. `updatedAt` is
 * `@updatedAt`, so Prisma would set it anyway, but an explicit value makes the intent plain.
 *
 * Every write that changes a project's contents does this, including renaming a palette, editing
 * a colour's note and deleting a palette. Someone who did any of those has worked on that project
 * and expects to find it at the top of the list, rather than under projects they have not touched.
 */
const touchParent = () => ({ update: { updatedAt: new Date() } })
const touchProjectOp = (tx: Prisma.TransactionClient, id: string) => tx.project.update({ where: { id }, data: { updatedAt: new Date() }, select: { id: true } })

// ---------- Projects ----------

export async function createProject(name: string): Promise<ActionResult<{ id: string }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = projectNameSchema.safeParse(name)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const project = await db.$transaction((tx) => resolveProject(tx, userId, { newProjectName: parsed.data }))
  if (!project.ok) return project
  refresh()
  return { ok: true, data: { id: project.data.id } }
}

export async function renameProject(input: { id: string; name: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = renameProjectSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const { count } = await db.project.updateMany({ where: { id: parsed.data.id, userId }, data: { name: parsed.data.name } })
  if (count === 0) return { ok: false, error: NOT_FOUND }
  refresh(parsed.data.id)
  return { ok: true, data: undefined }
}

/** Updates a project's description; empty removes it. Only the owner's project is touched. */
export async function setProjectDescription(input: { id: string; description: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = descriptionSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const { count } = await db.project.updateMany({ where: { id: parsed.data.id, userId }, data: { description: parsed.data.description } })
  if (count === 0) return { ok: false, error: NOT_FOUND }
  refresh(parsed.data.id)
  return { ok: true, data: undefined }
}

/** Deletes a project and every palette in it. */
export async function deleteProject(input: { id: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = idSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const { count } = await db.project.deleteMany({ where: { id: parsed.data.id, userId } })
  if (count === 0) return { ok: false, error: NOT_FOUND }
  refresh(parsed.data.id)
  return { ok: true, data: undefined }
}

// ---------- Palettes ----------

/** Saves the palette on the generator to a project, new or existing. */
export async function savePalette(
  input: SavePaletteInput,
): Promise<ActionResult<{ projectId: string; projectName: string; paletteId: string }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = savePaletteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }
  if (!(await allPaintsExist(parsed.data.paintIds))) return { ok: false, error: 'A colour in this palette is not in the catalogue.' }

  const saved = await db.$transaction(async (tx) => {
    const project = await resolveProject(tx, userId, parsed.data.to)
    if (!project.ok) return project
    const palette = await tx.palette.create({
      data: { projectId: project.data.id, name: parsed.data.name, paintIds: parsed.data.paintIds, harmony: parsed.data.harmony },
      select: { id: true },
    })
    await touchProjectOp(tx, project.data.id)
    return { ok: true as const, project: project.data, paletteId: palette.id }
  })
  if (!saved.ok) return saved
  refresh(saved.project.id)
  return { ok: true, data: { projectId: saved.project.id, projectName: saved.project.name, paletteId: saved.paletteId } }
}

/** Saves the generator's palette over the saved palette it was opened from. */
export async function updatePalette(
  input: UpdatePaletteInput,
): Promise<ActionResult<{ projectId: string; projectName: string; paletteId: string }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = updatePaletteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }
  if (!(await allPaintsExist(parsed.data.paintIds))) return { ok: false, error: 'A colour in this palette is not in the catalogue.' }

  const palette = await db.palette.findFirst({
    where: { id: parsed.data.id, project: { userId } },
    // `project: {}` selects all of the project's columns instead of only the name, which the result cannot show.
    select: { projectId: true, notes: true, project: { select: { name: true } } },
  })
  if (!palette) return { ok: false, error: NOT_FOUND }
  await db.palette.update({
    where: { id: parsed.data.id },
    data: {
      name: parsed.data.name,
      paintIds: parsed.data.paintIds,
      harmony: parsed.data.harmony,
      // Notes stay on colours that are still in the palette.
      notes: readNotes(palette.notes, parsed.data.paintIds),
      project: touchParent(),
    },
  })
  refresh(palette.projectId)
  return { ok: true, data: { projectId: palette.projectId, projectName: palette.project.name, paletteId: parsed.data.id } }
}
/** Adds one paint to the end of a saved palette, or starts a new palette with it. */
export async function addPaintToPalette(
  input: AddPaintInput,
): Promise<ActionResult<{ projectId: string; paletteName: string }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = addPaintSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }
  const { paintId, to } = parsed.data
  if (!(await allPaintsExist([paintId]))) return { ok: false, error: 'That paint is not in the catalogue.' }

  if ('paletteId' in to) {
    const result = await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT p."id"
        FROM "Palette" p
        JOIN "Project" project ON project."id" = p."projectId"
        WHERE p."id" = ${to.paletteId} AND project."userId" = ${userId}
        FOR UPDATE OF p
      `
      if (locked.length === 0) return { ok: false as const, error: NOT_FOUND }
      const palette = await tx.palette.findUniqueOrThrow({ where: { id: to.paletteId }, select: { id: true, name: true, projectId: true, paintIds: true } })
      if (palette.paintIds.includes(paintId)) return { ok: false as const, error: `${palette.name} already has this paint.` }
      if (palette.paintIds.length >= SAVED_MAX) return { ok: false as const, error: `${palette.name} is full (${SAVED_MAX} colours).` }
      await tx.palette.update({ where: { id: palette.id }, data: { paintIds: [...palette.paintIds, paintId], project: touchParent() } })
      return { ok: true as const, projectId: palette.projectId, paletteName: palette.name }
    })
    if (!result.ok) return result
    refresh(result.projectId)
    return { ok: true, data: { projectId: result.projectId, paletteName: result.paletteName } }
  }

  // A new palette needs two colours: the paint and its complementary colour.
  const catalogue = await getCatalogue()
  const complement = complementOf(catalogue, catalogue.byId.get(paintId)!)
  if (!complement) return { ok: false, error: 'No second colour could be found for this paint.' }

  const created = await db.$transaction(async (tx) => {
    const project = await resolveProject(tx, userId, to.in)
    if (!project.ok) return project
    await tx.palette.create({
      data: { projectId: project.data.id, name: to.name, paintIds: [paintId, complement.id], harmony: 'complementary' },
      select: { id: true },
    })
    await touchProjectOp(tx, project.data.id)
    return { ok: true as const, project: project.data }
  })
  if (!created.ok) return created
  refresh(created.project.id)
  return { ok: true, data: { projectId: created.project.id, paletteName: to.name } }
}

export async function renamePalette(input: { id: string; name: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = renamePaletteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const palette = await db.palette.findFirst({ where: { id: parsed.data.id, project: { userId } }, select: { projectId: true } })
  if (!palette) return { ok: false, error: NOT_FOUND }
  await db.palette.update({ where: { id: parsed.data.id }, data: { name: parsed.data.name, project: touchParent() } })
  refresh(palette.projectId)
  return { ok: true, data: undefined }
}

/** Replaces a palette's colours: used to reorder and remove. New paints must exist. */
export async function setPalettePaints(input: { id: string; paintIds: string[] }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = setPaintsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const palette = await db.palette.findFirst({
    where: { id: parsed.data.id, project: { userId } },
    select: { projectId: true, paintIds: true, notes: true },
  })
  if (!palette) return { ok: false, error: NOT_FOUND }
  const added = parsed.data.paintIds.filter((id) => !palette.paintIds.includes(id))
  if (!(await allPaintsExist(added))) return { ok: false, error: 'A colour is not in the catalogue.' }

  // A removed colour takes its note with it.
  await db.palette.update({
    where: { id: parsed.data.id },
    data: { paintIds: parsed.data.paintIds, notes: readNotes(palette.notes, parsed.data.paintIds), project: touchParent() },
  })
  refresh(palette.projectId)
  return { ok: true, data: undefined }
}

/** Sets, changes or (when empty) removes the note on one colour of a saved palette. */
export async function setColourNote(input: { paletteId: string; paintId: string; note: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = setNoteSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const palette = await db.palette.findFirst({
    where: { id: parsed.data.paletteId, project: { userId } },
    select: { projectId: true, paintIds: true, notes: true },
  })
  if (!palette) return { ok: false, error: NOT_FOUND }
  if (!palette.paintIds.includes(parsed.data.paintId)) return { ok: false, error: 'That colour is no longer in this palette.' }

  const notes = withNote(readNotes(palette.notes, palette.paintIds), parsed.data.paintId, parsed.data.note)
  await db.palette.update({ where: { id: parsed.data.paletteId }, data: { notes, project: touchParent() } })
  refresh(palette.projectId)
  return { ok: true, data: undefined }
}

export async function deletePalette(input: { id: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = idSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) }

  const palette = await db.palette.findFirst({ where: { id: parsed.data.id, project: { userId } }, select: { projectId: true } })
  if (!palette) return { ok: false, error: NOT_FOUND }
  // Keep the delete and parent timestamp in one transaction.
  await db.$transaction(async (tx) => {
    await tx.palette.delete({ where: { id: parsed.data.id }, select: { id: true } })
    await touchProjectOp(tx, palette.projectId)
  })
  refresh(palette.projectId)
  return { ok: true, data: undefined }
}
