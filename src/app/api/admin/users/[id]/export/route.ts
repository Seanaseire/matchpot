import { auth } from '@/lib/auth'
import { userDataExport } from '@/server/queries/admin'

/**
 * One account's data as a JSON file, for a data access request: GET /api/admin/users/<id>/export.
 * Admins only; anyone else gets the same 404 as any other missing page.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (session?.user?.role !== 'ADMIN') return new Response('Not found', { status: 404 })

  const { id } = await params
  const data = id.length <= 40 ? await userDataExport(id) : null
  if (!data) return new Response('Not found', { status: 404 })

  const name = (data.profile.username ?? data.profile.id).replace(/[^a-z0-9_-]/gi, '')
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="matchpot-data-${name}.json"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
