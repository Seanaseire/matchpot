'use server'

import { revalidatePath } from 'next/cache'

import { inferAttributes } from '@/lib/attributes'
import { auth } from '@/lib/auth'
import { hexToLab } from '@/lib/colour/convert'
import { inferContainers } from '@/lib/containers'
import { db } from '@/lib/db'
import { idSlug, knownBrand, paintIdFor, submissionSchema, type SubmissionInput } from '@/lib/submissions'
import type { ActionResult } from '@/server/actions/user'
import { recheckCatalogue } from '@/server/queries/paints'

/**
 * Admin actions. Each one checks for the ADMIN role first (from the database, via the
 * session), so a normal account calling them directly gets nowhere. Admins cannot disable or
 * delete themselves here, and no action here grants or removes the admin role.
 */

const NO = 'Only admins can do that.'
const ALREADY_REVIEWED = 'That submission has already been reviewed.'

/** Thrown inside approveSubmission's transaction to roll it back. Never leaves this module. */
class AlreadyReviewed extends Error {}

async function adminId(): Promise<string | null> {
  const session = await auth()
  return session?.user.id && session.user.role === 'ADMIN' ? session.user.id : null
}

const id40 = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40

function refresh() {
  revalidatePath('/admin', 'layout')
  revalidatePath('/explore')
}

// ---------- Users ----------

/** Deletes an account and everything in it, as the owner can from Settings. */
export async function deleteUserAsAdmin(input: { userId: string; confirm?: string }): Promise<ActionResult> {
  const me = await adminId()
  if (!me) return { ok: false, error: NO }
  if (!id40(input?.userId)) return { ok: false, error: 'That is not valid.' }
  if (input.userId === me) return { ok: false, error: 'Delete your own account from Settings.' }
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { email: true, username: true } })
  if (!user) return { ok: false, error: 'That account could not be found.' }
  const expected = user.username ?? user.email
  if (String(input.confirm ?? '').trim().toLowerCase() !== expected.toLowerCase()) return { ok: false, error: `Type ${expected} to confirm.` }
  await db.$transaction([
    db.verificationToken.deleteMany({ where: { identifier: user.email } }),
    db.user.delete({ where: { id: input.userId } }),
  ])
  refresh()
  return { ok: true, data: undefined }
}

/**
 * Disables an account: it is logged out everywhere and cannot log in again until it is
 * enabled. Nothing is deleted. The admin types the username (or the email, if there is no
 * username yet) to confirm, as for deleting.
 */
export async function disableUser(input: { userId: string; confirm?: string }): Promise<ActionResult> {
  const me = await adminId()
  if (!me) return { ok: false, error: NO }
  if (!id40(input?.userId)) return { ok: false, error: 'That is not valid.' }
  if (input.userId === me) return { ok: false, error: 'You cannot disable your own account.' }
  const user = await db.user.findUnique({ where: { id: input.userId }, select: { email: true, username: true } })
  if (!user) return { ok: false, error: 'That account could not be found.' }
  const expected = user.username ?? user.email
  if (String(input.confirm ?? '').trim().toLowerCase() !== expected.toLowerCase()) return { ok: false, error: `Type ${expected} to confirm.` }
  await db.$transaction([
    db.user.update({ where: { id: input.userId }, data: { disabledAt: new Date() } }),
    db.session.deleteMany({ where: { userId: input.userId } }),
    db.verificationToken.deleteMany({ where: { identifier: user.email } }),
  ])
  refresh()
  return { ok: true, data: undefined }
}

/** Lets a disabled account log in again. */
export async function enableUser(input: { userId: string }): Promise<ActionResult> {
  if (!(await adminId())) return { ok: false, error: NO }
  if (!id40(input?.userId)) return { ok: false, error: 'That is not valid.' }
  const { count } = await db.user.updateMany({ where: { id: input.userId }, data: { disabledAt: null } })
  if (count === 0) return { ok: false, error: 'That account could not be found.' }
  refresh()
  return { ok: true, data: undefined }
}

// ---------- Community ----------

/** Hides a public project: it becomes private and its owner cannot make it public again. */
export async function hideProject(input: { projectId: string }): Promise<ActionResult> {
  if (!(await adminId())) return { ok: false, error: NO }
  if (!id40(input?.projectId)) return { ok: false, error: 'That is not valid.' }
  const { count } = await db.project.updateMany({ where: { id: input.projectId }, data: { isPublic: false, hiddenAt: new Date() } })
  if (count === 0) return { ok: false, error: 'That project could not be found.' }
  await db.report.updateMany({ where: { projectId: input.projectId, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedAt: new Date() } })
  refresh()
  return { ok: true, data: undefined }
}

/** Lifts a hide. The project stays private until its owner makes it public again. */
export async function unhideProject(input: { projectId: string }): Promise<ActionResult> {
  if (!(await adminId())) return { ok: false, error: NO }
  if (!id40(input?.projectId)) return { ok: false, error: 'That is not valid.' }
  await db.project.updateMany({ where: { id: input.projectId }, data: { hiddenAt: null } })
  refresh()
  return { ok: true, data: undefined }
}

export async function deleteProjectAsAdmin(input: { projectId: string }): Promise<ActionResult> {
  if (!(await adminId())) return { ok: false, error: NO }
  if (!id40(input?.projectId)) return { ok: false, error: 'That is not valid.' }
  const { count } = await db.project.deleteMany({ where: { id: input.projectId } })
  if (count === 0) return { ok: false, error: 'That project could not be found.' }
  refresh()
  return { ok: true, data: undefined }
}

/** Closes a report without acting on the project. */
export async function dismissReport(input: { reportId: string }): Promise<ActionResult> {
  if (!(await adminId())) return { ok: false, error: NO }
  if (!id40(input?.reportId)) return { ok: false, error: 'That is not valid.' }
  await db.report.updateMany({ where: { id: input.reportId, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedAt: new Date() } })
  refresh()
  return { ok: true, data: undefined }
}

/** Closes a colour report (from /admin/colours), whether or not the colour was changed. */
export async function resolvePaintReport(input: { reportId: string }): Promise<ActionResult> {
  if (!(await adminId())) return { ok: false, error: NO }
  if (!id40(input?.reportId)) return { ok: false, error: 'That is not valid.' }
  await db.paintReport.updateMany({ where: { id: input.reportId, status: 'OPEN' }, data: { status: 'RESOLVED', resolvedAt: new Date() } })
  refresh()
  return { ok: true, data: undefined }
}

// ---------- Submissions ----------

/**
 * Approves a submission and adds the paint to the catalogue, with any corrections the admin
 * made to its details. Blank type or finish are worked out as for imported paints. The site
 * picks the new paint up within a couple of minutes (the catalogue cache checks for changes).
 */
export async function approveSubmission(input: { id: string; values: SubmissionInput }): Promise<ActionResult<{ paintId: string }>> {
  const me = await adminId()
  if (!me) return { ok: false, error: NO }
  if (!id40(input?.id)) return { ok: false, error: 'That is not valid.' }
  const parsed = submissionSchema.safeParse(input.values)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message }
  const values = parsed.data

  // A quick answer in the normal case. The real guard is inside the transaction below, because
  // two admins can both pass this check before either of them writes.
  const submission = await db.paintSubmission.findUnique({ where: { id: input.id }, select: { status: true } })
  if (!submission || submission.status !== 'PENDING') return { ok: false, error: ALREADY_REVIEWED }
  if (values.brandId && !(await db.brand.findUnique({ where: { id: values.brandId }, select: { id: true } }))) return { ok: false, error: 'That brand is not in the catalogue.' }
  // A new brand that matches a listed one (by name, alias or id) is that brand.
  // an unfiltered findMany only reads more columns; knownBrand uses just id, name and aliases.
  const known = values.newBrand ? knownBrand(await db.brand.findMany({ select: { id: true, name: true, aliases: true } }), values.newBrand) : undefined
  const newBrand = values.newBrand && !known ? values.newBrand : null
  const s = { ...values, brandId: values.brandId ?? known?.id ?? idSlug(values.newBrand!) }

  let paintId: string
  try {
    paintId = await db.$transaction(async (tx) => {
      if (newBrand) await tx.brand.create({ data: { id: s.brandId, name: newBrand } })
      const range = s.range
        ? await tx.range.upsert({ where: { brandId_name: { brandId: s.brandId, name: s.range } }, create: { brandId: s.brandId, name: s.range }, update: {}, select: { id: true } })
        : null
      // ids start with the brand id, so another brand's paint ids never collide with a new one; dropping the filter only reads more rows.
      const taken = new Set((await tx.paint.findMany({ where: { brandId: s.brandId }, select: { id: true } })).map((p) => p.id))
      const id = paintIdFor(s, (x) => taken.has(x))
      const inferred = inferAttributes({ brand: s.brandId, range: s.range, name: s.name, code: s.code })
      const lab = hexToLab(s.hex)
      await tx.paint.create({
        data: {
          id,
          brandId: s.brandId,
          rangeId: range?.id ?? null,
          name: s.name,
          code: s.code,
          hex: s.hex,
          labL: lab.L,
          labA: lab.a,
          labB: lab.b,
          type: s.type ?? inferred.type,
          finish: s.finish ?? inferred.finish,
          containers: inferContainers({ brand: s.brandId, range: s.range }),
          source: 'community',
          confidence: 'unverified',
        },
      })
      const { count } = await tx.paintSubmission.updateMany({
        where: { id: input.id, status: 'PENDING' },
        data: { ...s, newBrand: null, status: 'APPROVED', paintId: id, reviewedAt: new Date(), reviewedById: me },
      })
      // Still PENDING is the condition for approving it. If another admin approved it between
      // the check above and here, this matches nothing, and failing the transaction undoes the
      // paint and any brand created with it, so the catalogue never gains a duplicate.
      if (count === 0) throw new AlreadyReviewed()
      return id
    })
  } catch (error) {
    if (error instanceof AlreadyReviewed) return { ok: false, error: ALREADY_REVIEWED }
    throw error
  }
  recheckCatalogue()
  refresh()
  revalidatePath('/submissions')
  return { ok: true, data: { paintId } }
}

export async function rejectSubmission(input: { id: string; reviewNote: string }): Promise<ActionResult> {
  const me = await adminId()
  if (!me) return { ok: false, error: NO }
  if (!id40(input?.id)) return { ok: false, error: 'That is not valid.' }
  const note = String(input.reviewNote ?? '').trim().slice(0, 300) || null
  const { count } = await db.paintSubmission.updateMany({
    where: { id: input.id, status: 'PENDING' },
    data: { status: 'REJECTED', reviewNote: note, reviewedAt: new Date(), reviewedById: me },
  })
  if (count === 0) return { ok: false, error: ALREADY_REVIEWED }
  refresh()
  revalidatePath('/submissions')
  return { ok: true, data: undefined }
}
