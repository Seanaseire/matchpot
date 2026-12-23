import 'server-only'

import { cache } from 'react'

import { requireAdmin } from '@/lib/auth-helpers'
import { db } from '@/lib/db'
import { escapeLike } from '@/lib/escape-like'
import { getCatalogue } from '@/server/queries/paints'

/** Admin reads authorize at the data source as well as in the admin layout and pages. */

export const ADMIN_QUEUE_PAGE_SIZE = 50

/**
 * The counts on the admin navigation. Wrapped in `cache` because the layout needs them on every
 * admin page and the overview shows two of the three, so one request reads them once.
 */
export const adminNavCounts = cache(async function adminNavCounts(): Promise<{ submissions: number; community: number; colours: number }> {
  await requireAdmin()
  const [submissions, community, colours] = await Promise.all([
    db.paintSubmission.count({ where: { status: 'PENDING' } }),
    db.report.count({ where: { status: 'OPEN' } }),
    db.paintReport.count({ where: { status: 'OPEN' } }),
  ])
  return { submissions, community, colours }
})

export async function adminOverview() {
  await requireAdmin()
  const [users, admins, projects, publicProjects, palettes, collection, communityPaints, recent, counts] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { role: 'ADMIN' } }),
    db.project.count(),
    db.project.count({ where: { isPublic: true, hiddenAt: null } }),
    db.palette.count(),
    db.collectionItem.count(),
    db.paint.count({ where: { source: 'community' } }),
    db.user.findMany({ orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, username: true, email: true, createdAt: true } }),
    // The layout has already asked for these on this request, so they come from the cache.
    adminNavCounts(),
  ])
  return { users, admins, projects, publicProjects, palettes, collection, pending: counts.submissions, reports: counts.community, communityPaints, recent }
}

export async function adminUsers(q: string) {
  await requireAdmin()
  const text = escapeLike(q)
  const where = q
    ? { OR: [{ username: { contains: text, mode: 'insensitive' as const } }, { email: { contains: text, mode: 'insensitive' as const } }] }
    : {}
  const [rows, total] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, username: true, email: true, role: true, disabledAt: true, createdAt: true, _count: { select: { projects: true, submissions: true } } },
    }),
    db.user.count({ where }),
  ])
  return { rows, total }
}

export async function adminCommunity(page = 1) {
  await requireAdmin()
  const current = Math.max(1, Math.floor(page) || 1)
  const where = { status: 'OPEN' as const }
  const [reports, reportsTotal, publicProjects, hidden] = await Promise.all([
    db.report.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      skip: (current - 1) * ADMIN_QUEUE_PAGE_SIZE,
      take: ADMIN_QUEUE_PAGE_SIZE,
      select: {
        id: true, reason: true, createdAt: true,
        reporter: { select: { username: true } },
        project: { select: { id: true, name: true, slug: true, isPublic: true, user: { select: { username: true } } } },
      },
    }),
    db.report.count({ where }),
    db.project.findMany({
      where: { isPublic: true, hiddenAt: null },
      orderBy: { publishedAt: 'desc' },
      take: 100,
      select: { id: true, name: true, slug: true, publishedAt: true, user: { select: { username: true } }, _count: { select: { palettes: true, reports: true } } },
    }),
    db.project.findMany({
      where: { hiddenAt: { not: null } },
      orderBy: { hiddenAt: 'desc' },
      take: 50,
      select: { id: true, name: true, hiddenAt: true, user: { select: { username: true } } },
    }),
  ])
  return { reports, reportsTotal, reportPage: current, reportPages: Math.max(1, Math.ceil(reportsTotal / ADMIN_QUEUE_PAGE_SIZE)), publicProjects, hidden }
}

/** Colour reports: open ones oldest first, and the last 20 resolved, with the paint and reporter. */
export async function adminColourReports(page = 1) {
  await requireAdmin()
  const current = Math.max(1, Math.floor(page) || 1)
  const where = { status: 'OPEN' as const }
  const select = { id: true, paintId: true, issue: true, suggestedHex: true, note: true, createdAt: true, resolvedAt: true, reporter: { select: { username: true } } } as const
  const [open, openTotal, resolved, catalogue] = await Promise.all([
    db.paintReport.findMany({ where, orderBy: { createdAt: 'asc' }, skip: (current - 1) * ADMIN_QUEUE_PAGE_SIZE, take: ADMIN_QUEUE_PAGE_SIZE, select }),
    db.paintReport.count({ where }),
    db.paintReport.findMany({ where: { status: 'RESOLVED' }, orderBy: { resolvedAt: 'desc' }, take: 20, select }),
    getCatalogue(),
  ])
  const withPaint = <R extends { paintId: string }>(rows: R[]) =>
    rows.map((r) => {
      const p = catalogue.byId.get(r.paintId)
      return { ...r, paint: p ? { id: p.id, name: p.name, brandName: p.brandName, range: p.range, code: p.code, hex: p.hex, type: p.type } : null }
    })
  const counts = open.length
    ? await db.paintReport.groupBy({ by: ['paintId'], where: { status: 'OPEN', paintId: { in: [...new Set(open.map((r) => r.paintId))] } }, _count: { _all: true } })
    : []
  const perPaint = new Map(counts.map((r) => [r.paintId, r._count._all]))
  return {
    open: withPaint(open).map((r) => ({ ...r, samePaint: perPaint.get(r.paintId) ?? 1 })),
    openTotal,
    openPage: current,
    openPages: Math.max(1, Math.ceil(openTotal / ADMIN_QUEUE_PAGE_SIZE)),
    resolved: withPaint(resolved),
  }
}
/**
 * Everything held about one account, for a data access request (GDPR). Returns null if there
 * is no such account. Sign-in tokens and session tokens are left out: they are credentials,
 * not the person's data. Authorization is checked here, at the data source.
 */
export async function userDataExport(userId: string) {
  await requireAdmin()
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, emailVerified: true, image: true, username: true, role: true,
      disabledAt: true, createdAt: true, updatedAt: true,
      accounts: { select: { type: true, provider: true, providerAccountId: true, scope: true } },
      sessions: { select: { expires: true } },
      projects: { orderBy: { createdAt: 'asc' }, include: { palettes: { orderBy: { createdAt: 'asc' } } } },
      collection: { orderBy: { createdAt: 'asc' }, select: { paintId: true, createdAt: true } },
      reports: { orderBy: { createdAt: 'asc' }, select: { id: true, projectId: true, reason: true, status: true, createdAt: true, resolvedAt: true } },
      paintReports: { orderBy: { createdAt: 'asc' } },
      submissions: { orderBy: { createdAt: 'asc' } },
      reviews: { orderBy: { reviewedAt: 'asc' }, select: { id: true, status: true, reviewNote: true, reviewedAt: true, paintId: true } },
    },
  })
  if (!user) return null
  const { accounts, sessions, projects, collection, reports, paintReports, submissions, reviews, ...profile } = user
  return {
    exportedAt: new Date().toISOString(),
    profile,
    signInMethods: accounts,
    sessionExpiries: sessions.map((s) => s.expires),
    projects,
    collection,
    reportsOnProjects: reports,
    reportsOnPaintColours: paintReports,
    paintSubmissions: submissions,
    submissionsReviewed: reviews,
  }
}
