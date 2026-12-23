import { db } from '@/lib/db'
import { recheckCatalogue } from '@/server/queries/paints'

/**
 * Empties every table (not the migrations record), so each test starts from nothing, and makes
 * the in-memory catalogue reload.
 */
export async function resetDatabase(): Promise<void> {
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`
    select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`
  if (tables.length === 0) return
  const list = tables.map((t) => `"public"."${t.tablename.replace(/"/g, '""')}"`).join(', ')
  await db.$executeRawUnsafe(`truncate table ${list} restart identity cascade`)
  recheckCatalogue()
}
