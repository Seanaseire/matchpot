import 'server-only'

import { requireAdmin } from '@/lib/auth-helpers'
import { db } from '@/lib/db'
import { getCatalogue } from '@/server/queries/paints'

export interface SubmissionRow {
  id: string
  /** Null for a brand not in the catalogue yet (newBrand). */
  brandId: string | null
  newBrand: string | null
  brandName: string
  name: string
  code: string | null
  range: string | null
  hex: string
  type: string | null
  finish: string | null
  note: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewNote: string | null
  createdAt: Date
  /** The paint made from it, if approved and still in the catalogue. */
  paintId: string | null
  submitter?: string
}

const SELECT = {
  id: true, brandId: true, newBrand: true, name: true, code: true, range: true, hex: true, type: true, finish: true, note: true,
  status: true, reviewNote: true, createdAt: true, paintId: true,
} as const

async function withBrands<T extends { brandId: string | null; newBrand: string | null; paintId: string | null }>(rows: T[]) {
  const catalogue = await getCatalogue()
  const brands = new Map(catalogue.brands.map((b) => [b.id, b.name]))
  return rows.map(({ brandId, paintId, ...r }) => ({
    ...r,
    brandId,
    brandName: brandId ? (brands.get(brandId) ?? brandId) : `${r.newBrand} (new brand)`,
    paintId: paintId && catalogue.byId.has(paintId) ? paintId : null,
  }))
}

/** The caller's own submissions, newest first. */
export async function listMySubmissions(userId: string): Promise<SubmissionRow[]> {
  const rows = await db.paintSubmission.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, select: SELECT })
  return withBrands(rows)
}

/** For admins: submissions with a status, oldest first for pending (a queue), newest first otherwise. */
export async function listSubmissions(status: 'PENDING' | 'APPROVED' | 'REJECTED'): Promise<SubmissionRow[]> {
  await requireAdmin()
  const rows = await db.paintSubmission.findMany({
    where: { status },
    orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
    take: 100,
    // a bare user relation returns every column, but only username is read from it below.
    select: { ...SELECT, user: { select: { username: true } } },
  })
  return (await withBrands(rows)).map(({ user, ...r }) => ({ ...r, submitter: user.username ?? 'someone' }))
}
