import { execSync } from 'node:child_process'

import { testDatabaseUrl } from './test-database'

/**
 * Creates and migrates the integration test database before any test runs. Needs the Docker
 * database (`npm run db:up`). The database lives in the same container as the development one
 * (painter-postgres), under its own name, so development data is never touched.
 */
export default function setup(): void {
  const url = testDatabaseUrl()
  const name = url.pathname.replace(/^\//, '')
  try {
    // createdb runs inside the container, so no local Postgres client is needed.
    execSync(`docker exec painter-postgres createdb -U ${decodeURIComponent(url.username)} ${name}`, { stdio: 'ignore' })
  } catch {
    // It exists already.
  }
  // `migrate deploy` applies the committed migrations and never creates new ones.
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: { ...process.env, DATABASE_URL: url.href } })
}
