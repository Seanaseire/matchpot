'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { PAINT_LIST_MAX_ROWS, PaintListTooComplex, parsePaintList, resolvePaintList, type ListBrand } from '@/lib/paint-list'
import type { SearchablePaint } from '@/lib/search'
import { paintIdSchema } from '@/lib/validations/palette'
import type { ActionResult } from '@/server/actions/user'
import { lockAccount } from '@/server/db-locks'
import type { CollectionPaint } from '@/server/queries/collection'
import { getCatalogue } from '@/server/queries/paints'
import { currentClientAddress, RATE_LIMITS, rateLimitMessage, takeRateLimits } from '@/server/rate-limit'

/**
 * Adding and removing paints in the caller's collection. As with every action: a full
 * account from the session, Zod on the input, and only the caller's own rows are touched.
 */

/** Enough for the largest real collections, while stopping one account filling the database. */
const COLLECTION_MAX = 3000

const NOT_LOGGED_IN = 'You need to be logged in with a username to do that.'

async function accountId(): Promise<string | null> {
  const session = await auth()
  return session?.user.id && session.user.username ? session.user.id : null
}

function refresh(paintId: string) {
  revalidatePath('/collection')
  revalidatePath(`/paints/${paintId}`)
}

export async function addToCollection(paintId: string): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = paintIdSchema.safeParse(paintId)
  if (!parsed.success) return { ok: false, error: 'Unknown paint.' }
  if (!(await getCatalogue()).byId.has(parsed.data)) return { ok: false, error: 'That paint is not in the catalogue.' }

  // Adding a paint that is already there is not an error: the button may be out of date.
  const result = await db.$transaction(async (tx) => {
    await lockAccount(tx, userId)
    const existing = await tx.collectionItem.findUnique({ where: { userId_paintId: { userId, paintId: parsed.data } }, select: { paintId: true } })
    if (existing) return { ok: true as const }
    if ((await tx.collectionItem.count({ where: { userId } })) >= COLLECTION_MAX) {
      return { ok: false as const, error: `A collection can hold at most ${COLLECTION_MAX} paints.` }
    }
    await tx.collectionItem.create({ data: { userId, paintId: parsed.data } })
    return { ok: true as const }
  })
  if (!result.ok) return result

  refresh(parsed.data)
  return { ok: true, data: undefined }
}

export async function removeFromCollection(paintId: string): Promise<ActionResult> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = paintIdSchema.safeParse(paintId)
  if (!parsed.success) return { ok: false, error: 'Unknown paint.' }

  await db.collectionItem.deleteMany({ where: { userId, paintId: parsed.data } })
  refresh(parsed.data)
  return { ok: true, data: undefined }
}

// ---------- Importing a list (src/lib/paint-list.ts) ----------

/** One line of an imported list, checked against the catalogue, for the preview. */
/** One line of an imported list, checked against the catalogue, for the preview. */
export type CheckedLine = {
  line: number
  /** What the line said, for messages: "Citadel Macragge Blue". */
  text: string
} & (
  | { status: 'found'; paint: CollectionPaint }
  /** `others`: how many other paints had the same name. */
  | { status: 'guessed'; paint: CollectionPaint; others: number }
  /** `likely`: whether it is close enough to tick for adding. */
  | { status: 'suggested'; paint: CollectionPaint; likely: boolean }
  | { status: 'not-found'; reason: string }
)

const toCollectionPaint = (p: SearchablePaint): CollectionPaint => ({
  id: p.id,
  name: p.name,
  brandName: p.brandName,
  range: p.range,
  code: p.code,
  hex: p.hex,
  type: p.type,
  finish: p.finish,
})

/** Reads a pasted or uploaded list and matches each line to a paint. Changes nothing. */
export async function checkPaintList(text: string): Promise<ActionResult<CheckedLine[]>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  if (typeof text !== 'string') return { ok: false, error: 'That list could not be read.' }

  const accountRule = RATE_LIMITS.importAccount
  const ipRule = RATE_LIMITS.importIp
  const limited = await takeRateLimits([
    { scope: 'paint-import:account', identity: userId, ...accountRule },
    { scope: 'paint-import:ip', identity: await currentClientAddress(), ...ipRule },
  ])
  if (!limited.allowed) return { ok: false, error: rateLimitMessage(limited) }

  const parsed = parsePaintList(text)
  if (!parsed.ok) return { ok: false, error: parsed.error }

  const catalogue = await getCatalogue()
  const brands = new Map<string, ListBrand>()
  for (const p of catalogue.paints) brands.set(p.brand, { id: p.brand, name: p.brandName, aliases: p.brandAliases })
  const rowKey = (row: { brand: string; name: string; code: string; range: string }) =>
    JSON.stringify([row.brand, row.name, row.code, row.range].map((value) => value.toLowerCase()))
  const uniqueRows = [...new Map(parsed.rows.map((row) => [rowKey(row), row] as const)).values()]
  let uniqueResolved: ReturnType<typeof resolvePaintList>
  try {
    uniqueResolved = resolvePaintList(uniqueRows, catalogue.paints, [...brands.values()])
  } catch (error) {
    if (error instanceof PaintListTooComplex) {
      return { ok: false, error: 'Too many paints need fuzzy matching. Correct the unmatched names or split the list.' }
    }
    throw error
  }
  const byKey = new Map(uniqueResolved.map((result) => [rowKey(result.row), result] as const))
  const resolved = parsed.rows.map((row) => ({ ...byKey.get(rowKey(row))!, row }) as (typeof uniqueResolved)[number])

  return {
    ok: true,
    data: resolved.map((r): CheckedLine => {
      const base = { line: r.row.line, text: [r.row.brand, r.row.name, r.row.code].filter(Boolean).join(' ') }
      if (r.status === 'not-found') return { ...base, status: r.status, reason: r.reason }
      const paint = toCollectionPaint(catalogue.byId.get(r.paintId)!)
      if (r.status === 'guessed') return { ...base, status: r.status, paint, others: r.others }
      if (r.status === 'suggested') return { ...base, status: r.status, paint, likely: r.likely }
      return { ...base, status: r.status, paint }
    }),
  }
}

const idsSchema = z.array(paintIdSchema).min(1).max(PAINT_LIST_MAX_ROWS)

/** Adds several paints at once. Ones already in the collection are skipped, not an error. */
export async function addPaintsToCollection(paintIds: string[]): Promise<ActionResult<{ added: number }>> {
  const userId = await accountId()
  if (!userId) return { ok: false, error: NOT_LOGGED_IN }
  const parsed = idsSchema.safeParse(paintIds)
  if (!parsed.success) return { ok: false, error: 'That list could not be added.' }
  const catalogue = await getCatalogue()
  const wanted = [...new Set(parsed.data)].filter((id) => catalogue.byId.has(id))

  const result = await db.$transaction(async (tx) => {
    await lockAccount(tx, userId)
    const have = new Set((await tx.collectionItem.findMany({ where: { userId }, select: { paintId: true } })).map((r) => r.paintId))
    const fresh = wanted.filter((id) => !have.has(id))
    if (have.size + fresh.length > COLLECTION_MAX) {
      return {
        ok: false as const,
        error: `A collection can hold at most ${COLLECTION_MAX} paints. There is room for ${Math.max(0, COLLECTION_MAX - have.size)} more.`,
      }
    }
    const { count } = await tx.collectionItem.createMany({ data: fresh.map((paintId) => ({ userId, paintId })), skipDuplicates: true })
    return { ok: true as const, count }
  })
  if (!result.ok) return result
  revalidatePath('/collection')
  return { ok: true, data: { added: result.count } }
}