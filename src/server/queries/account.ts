import 'server-only'

import { db } from '@/lib/db'

/** What an account holds, for the settings page and the delete confirmation. The account exists: callers have its session. */
export async function accountSummary(userId: string) {
  const [user, projects, palettes, collection] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, createdAt: true, accounts: { select: { provider: true } } } }),
    db.project.count({ where: { userId } }),
    db.palette.count({ where: { project: { userId } } }),
    db.collectionItem.count({ where: { userId } }),
  ])
  return {
    email: user.email,
    since: user.createdAt,
    google: user.accounts.some((a) => a.provider === 'google'),
    projects,
    palettes,
    collection,
  }
}
