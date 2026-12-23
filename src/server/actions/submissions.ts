'use server'

import { revalidatePath } from 'next/cache'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { escapeLike } from '@/lib/escape-like'
import { knownBrand, PENDING_MAX, sameKey, submissionSchema, type SubmissionInput } from '@/lib/submissions'
import type { ActionResult } from '@/server/actions/user'
import { lockAccount } from '@/server/db-locks'
import { getCatalogue } from '@/server/queries/paints'

/**
 * Submitting a paint that is missing from the catalogue. It waits for an admin to approve it
 * (src/server/actions/admin.ts). The submitter can see their own submissions and withdraw
 * pending ones; nobody else sees them except admins.
 */

const NOT_LOGGED_IN = 'You need to be logged in with a username to do that.'

async function accountId(): Promise<string | null> {
  const session = await auth()
  return session?.user.id && session.user.username ? session.user.id : null
}

export async function submitPaint(input: SubmissionInput): Promise<ActionResult<{ id: string }> | { ok: false; error: string; existing?: { id: string; name: string } }> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = submissionSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message }
  let s = parsed.data

  const catalogue = await getCatalogue()
  // A "new" brand that is already listed (by name or alias) becomes that brand.
  if (s.newBrand) {
    // an unfiltered findMany only reads more columns; knownBrand uses just id, name and aliases.
    const known = knownBrand(await db.brand.findMany({ select: { id: true, name: true, aliases: true } }), s.newBrand)
    if (known) s = { ...s, brandId: known.id, newBrand: null }
  }
  if (s.brandId && !catalogue.brands.some((b) => b.id === s.brandId)) return { ok: false, error: 'Choose a brand from the list.' }
  // Already in the catalogue: the same brand and the same code, or the same name.
  const existing = catalogue.paints.find((p) => p.brand === s.brandId && (sameKey(p.code, s.code) || sameKey(p.name, s.name)))
  if (existing) return { ok: false, error: `${existing.brandName} ${existing.name} is already in the catalogue.`, existing: { id: existing.id, name: existing.name } }

  // The same paint already waiting. Escaped: `equals` with `mode: 'insensitive'` compiles to
  // ILIKE, so an unescaped `%` or `_` in the typed text would match another submission.
  const sameBrand = s.brandId ? { brandId: s.brandId } : { newBrand: { equals: escapeLike(s.newBrand!), mode: 'insensitive' as const } }
  const result = await db.$transaction(async (tx) => {
    await lockAccount(tx, userId)
    const pending = await tx.paintSubmission.count({ where: { userId, status: 'PENDING' } })
    if (pending >= PENDING_MAX) {
      return { ok: false as const, error: `You have ${PENDING_MAX} submissions waiting for review. Please wait for some to be reviewed.` }
    }
    const duplicate = await tx.paintSubmission.findFirst({
      where: { userId, status: 'PENDING', ...sameBrand, name: { equals: escapeLike(s.name), mode: 'insensitive' } },
      select: { id: true },
    })
    if (duplicate) return { ok: false as const, error: 'You have already submitted this paint. It is waiting for review.' }
    const created = await tx.paintSubmission.create({ data: { userId, ...s }, select: { id: true } })
    return { ok: true as const, id: created.id }
  })
  if (!result.ok) return result

  revalidatePath('/submissions')
  revalidatePath('/admin', 'layout')
  return { ok: true, data: { id: result.id } }
}

/** Withdraws one of the caller's pending submissions. */
export async function withdrawSubmission(input: { id: string }): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  if (typeof input?.id !== 'string' || input.id.length > 40) return { ok: false, error: 'That submission could not be found.' }
  const { count } = await db.paintSubmission.deleteMany({ where: { id: input.id, userId, status: 'PENDING' } })
  if (count === 0) return { ok: false, error: 'That submission could not be found, or has already been reviewed.' }
  revalidatePath('/submissions')
  revalidatePath('/admin', 'layout')
  return { ok: true, data: undefined }
}
