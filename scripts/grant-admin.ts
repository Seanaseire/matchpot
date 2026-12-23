/**
 * Give an account the ADMIN role, or take it away. This script is the only way to do it: the
 * admin pages cannot grant or remove admin.
 *
 *     npx tsx scripts/grant-admin.ts <username>             give the role
 *     npx tsx scripts/grant-admin.ts <username> --revoke    take it away
 *
 * A non-local database additionally requires --allow-remote, to make the target explicit.
 *
 * Uses DATABASE_URL (from .env.local locally). The change applies on the person's next request.
 */

import { existsSync } from 'node:fs'

import { PrismaClient } from '@prisma/client'

if (!process.env.DATABASE_URL && existsSync('.env.local')) process.loadEnvFile('.env.local')

const db = new PrismaClient()

async function main() {
  const username = process.argv[2]?.trim().toLowerCase()
  const revoke = process.argv.includes('--revoke')
  if (!username || username.startsWith('--')) {
    console.error('Usage: npx tsx scripts/grant-admin.ts <username> [--revoke] [--allow-remote]')
    process.exitCode = 1
    return
  }

  const database = new URL(process.env.DATABASE_URL ?? 'postgresql://unknown')
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(database.hostname)
  if (!local && !process.argv.includes('--allow-remote')) {
    console.error(`Refusing remote database ${database.hostname}. Re-run with --allow-remote after checking the target.`)
    process.exitCode = 1
    return
  }
  console.log(`Database: ${database.hostname}`)
  const user = await db.user.findUnique({ where: { username }, select: { id: true, role: true } })
  if (!user) {
    console.error(`No account with the username "${username}".`)
    process.exitCode = 1
    return
  }

  const role = revoke ? 'USER' : 'ADMIN'
  if (user.role === role) {
    console.log(`${username} is already ${revoke ? 'not an admin' : 'an admin'}. Nothing changed.`)
    return
  }
  await db.user.update({ where: { id: user.id }, data: { role } })
  console.log(revoke ? `${username} is no longer an admin.` : `${username} is now an admin.`)
}

main().finally(() => db.$disconnect())
