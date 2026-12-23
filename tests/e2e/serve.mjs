// Starts the app for the end-to-end tests, separately from development:
//
//   1. its own database (E2E_DATABASE_URL, default painter_e2e in the Docker container), created
//      if needed, migrated and seeded (tests/e2e/seed.ts, which empties it first);
//   2. a production build in its own folder (.next-e2e), unless E2E_SKIP_BUILD=1;
//   3. `next start` on port 3100.
//
// Run by Playwright (playwright.config.ts). Refuses a database that is not local, or whose name
// lacks "e2e", because the seed empties it.

import { execSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

const PORT = 3100
const DIST = '.next-e2e'
const fallback = process.env.TEST_DATABASE_URL?.replace(/\/[^/?]+(\?|$)/, '/painter_e2e$1')
const raw = process.env.E2E_DATABASE_URL ?? fallback
if (!raw) throw new Error('Set E2E_DATABASE_URL (or TEST_DATABASE_URL, which it is made from) in .env.local.')
const url = new URL(raw)
const name = url.pathname.slice(1)
if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) throw new Error(`Refusing to seed "${url.hostname}": use a local database.`)
if (!name.includes('e2e')) throw new Error(`Refusing to seed database "${name}": the name must contain "e2e".`)

const env = {
  ...process.env,
  DATABASE_URL: url.href,
  NEXT_DIST_DIR: DIST,
  AUTH_URL: `http://localhost:${PORT}`,
  AUTH_TRUST_HOST: 'true',
  AUTH_SECRET: process.env.AUTH_SECRET || 'e2e-secret-e2e-secret-e2e-secret-e2e',
  // No real email from tests.
  AUTH_RESEND_KEY: '',
}
const run = (command) => execSync(command, { stdio: 'inherit', env })

try {
  execSync(`docker exec painter-postgres createdb -U ${decodeURIComponent(url.username)} ${name}`, { stdio: 'ignore' })
} catch {
  // It exists already.
}
run('npx prisma migrate deploy')
run('npx tsx tests/e2e/seed.ts')

if (process.env.E2E_SKIP_BUILD !== '1' || !existsSync(DIST)) {
  // `next build` adds its build folder's types to tsconfig.json; put the file back after.
  const tsconfig = readFileSync('tsconfig.json', 'utf8')
  try {
    run('node node_modules/next/dist/bin/next build')
  } finally {
    writeFileSync('tsconfig.json', tsconfig)
  }
}

const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { stdio: 'inherit', env })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal))
server.on('exit', (code) => process.exit(code ?? 0))
