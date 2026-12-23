import 'server-only'

import type { Prisma } from '@prisma/client'

/** Serialises quota-sensitive writes for one account across all server instances. */
export async function lockAccount(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`
}
