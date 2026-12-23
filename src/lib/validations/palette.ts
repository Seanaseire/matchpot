import { z } from 'zod'

import { HARMONY_IDS } from '@/lib/colour/palette'

/**
 * Rules for projects and saved palettes, used by the forms and the server actions. Whether
 * each paint exists is checked on the server against the catalogue.
 */

export const NAME_MAX = 60
/** As in the generator. A palette started from a paint page gets its complementary colour too. */
export const SAVED_MIN = 2
export const SAVED_MAX = 10
/** Limits per account, so one account cannot fill the database. */
export const PROJECTS_MAX = 100
export const PALETTES_PER_PROJECT_MAX = 50

const name = (what: string) =>
  z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(
      z
        .string()
        .min(1, `Give the ${what} a name.`)
        .max(NAME_MAX, `Keep the name to ${NAME_MAX} characters or fewer.`),
    )

export const projectNameSchema = name('project')
export const paletteNameSchema = name('palette')

export const DESCRIPTION_MAX = 2000

/**
 * A project's description: plain text, line breaks kept (at most two blank lines in a row),
 * spaces at the ends trimmed. Empty becomes null, which removes it.
 */
export const descriptionSchema = z.object({
  id: z.string().min(1).max(40),
  description: z
    .string()
    .transform((s) => s.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{4,}/g, '\n\n\n').trim())
    .pipe(z.string().max(DESCRIPTION_MAX, `Keep the description to ${DESCRIPTION_MAX} characters or fewer.`))
    .transform((s) => s || null),
})

const id = z.string().min(1).max(40)

/** Paint ids as used in URLs: lowercase slugs. */
export const paintIdSchema = z
  .string()
  .max(120)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'Unknown paint.')

export const paintIdsSchema = z
  .array(paintIdSchema)
  .min(SAVED_MIN, `A palette needs at least ${SAVED_MIN} colours.`)
  .max(SAVED_MAX, `A palette can hold at most ${SAVED_MAX} colours.`)
  .refine((ids) => new Set(ids).size === ids.length, 'A colour is in the palette twice.')

/** Where a palette goes: an existing project, or a new one made with it. */
const destination = z.union([
  z.object({ projectId: id }),
  z.object({ newProjectName: projectNameSchema }),
])

export const savePaletteSchema = z.object({
  name: paletteNameSchema,
  paintIds: paintIdsSchema,
  harmony: z.enum(HARMONY_IDS as [string, ...string[]]).nullable(),
  to: destination,
})

export const addPaintSchema = z.object({
  paintId: paintIdSchema,
  /** An existing palette, or a new one in a project. */
  to: z.union([z.object({ paletteId: id }), z.object({ name: paletteNameSchema, in: destination })]),
})

export const updatePaletteSchema = z.object({
  id,
  name: paletteNameSchema,
  paintIds: paintIdsSchema,
  harmony: savePaletteSchema.shape.harmony,
})

/** A note on one colour in a saved palette. */
export const NOTE_MAX = 250

export const setNoteSchema = z.object({
  paletteId: id,
  paintId: paintIdSchema,
  note: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().max(NOTE_MAX, `Keep the note to ${NOTE_MAX} characters or fewer.`)),
})

/**
 * Renaming. The name rules live in the schema rather than being applied again by the caller, so
 * a caller cannot trust `id` alone and store an unchecked name. Projects and palettes differ
 * only in the wording of the error.
 */
export const renameProjectSchema = z.object({ id, name: projectNameSchema })
export const renamePaletteSchema = z.object({ id, name: paletteNameSchema })
export const setPaintsSchema = z.object({ id, paintIds: paintIdsSchema })
export const idSchema = z.object({ id })

export type SavePaletteInput = z.input<typeof savePaletteSchema>
export type UpdatePaletteInput = z.input<typeof updatePaletteSchema>
export type AddPaintInput = z.input<typeof addPaintSchema>
