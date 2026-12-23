import { auth } from '@/lib/auth'
import { writePaintList } from '@/lib/paint-list'
import { listCollection } from '@/server/queries/collection'

/**
 * The signed-in user's collection as a CSV file, in the import format (docs/paint-list-csv.md):
 * GET /api/collection. Linked from Settings.
 */
export async function GET() {
  const session = await auth()
  const userId = session?.user?.id && session.user.username ? session.user.id : null
  if (!userId) return new Response('Log in to download your collection.', { status: 401 })

  const { paints } = await listCollection(userId)
  return new Response(writePaintList(paints), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="matchpot-collection.csv"',
      'Cache-Control': 'private, no-store',
    },
  })
}
