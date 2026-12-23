import 'server-only'

import { checkCollection, type CollectionCheck } from '@/lib/collection-check'
import { db } from '@/lib/db'
import { getCatalogue } from '@/server/queries/paints'

/** Reads of a user's collection. Always filtered by the owner's id, taken from the session. */

export interface CollectionPaint {
  id: string
  name: string
  brandName: string
  range: string | null
  code: string | null
  hex: string
  type: string | null
  finish: string | null
}

export interface Collection {
  paints: CollectionPaint[]
  /** Paints saved earlier that are no longer in the catalogue. */
  missing: number
}

/** The collection, sorted by brand, then name. */
export async function listCollection(userId: string): Promise<Collection> {
  const [rows, catalogue] = await Promise.all([
    db.collectionItem.findMany({ where: { userId }, select: { paintId: true } }),
    getCatalogue(),
  ])
  const paints: CollectionPaint[] = []
  for (const { paintId } of rows) {
    const p = catalogue.byId.get(paintId)
    if (p) {
      paints.push({
        id: p.id,
        name: p.name,
        brandName: p.brandName,
        range: p.range,
        code: p.code,
        hex: p.hex,
        type: p.type,
        finish: p.finish,
      })
    }
  }
  paints.sort((a, b) => a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name))
  return { paints, missing: rows.length - paints.length }
}

export async function isInCollection(userId: string, paintId: string): Promise<boolean> {
  return (await db.collectionItem.count({ where: { userId, paintId } })) > 0
}

/** The ids of the paints a user owns, for marking and filtering matches. */
export async function ownedPaintIds(userId: string): Promise<ReadonlySet<string>> {
  const rows = await db.collectionItem.findMany({ where: { userId }, select: { paintId: true } })
  return new Set(rows.map((r) => r.paintId))
}

/**
 * Which of these paints the user owns, and for the rest the closest owned stand-ins
 * (src/lib/collection-check.ts). For "Check my paints" on project pages.
 */
export async function collectionCheck(userId: string, paintIds: readonly string[]): Promise<CollectionCheck> {
  const [owned, catalogue] = await Promise.all([ownedPaintIds(userId), getCatalogue()])
  const pick = (ids: Iterable<string>) => [...ids].flatMap((id) => catalogue.byId.get(id) ?? [])
  return checkCollection(pick(paintIds), pick(owned))
}

/** The owned paint ids for the session's full account, or null for a guest. */
export async function ownedForSession(
  session: { user?: { id?: string; username?: string | null } } | null,
): Promise<ReadonlySet<string> | null> {
  return session?.user?.id && session.user.username ? ownedPaintIds(session.user.id) : null
}
