import { existsSync } from 'node:fs'

/**
 * The integration test database's address, checked. Integration tests empty every table, so
 * this refuses anything that is not plainly a disposable local database: the host must be this
 * machine and the database name must contain "test".
 */
export function testDatabaseUrl(): URL {
  if (!process.env.TEST_DATABASE_URL && existsSync('.env.local')) process.loadEnvFile('.env.local')
  const raw = process.env.TEST_DATABASE_URL
  if (!raw) {
    throw new Error('TEST_DATABASE_URL is not set. Add it to .env.local (see .env.example), then run `npm run db:up`.')
  }
  const url = new URL(raw)
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) {
    throw new Error(`Refusing to run integration tests against "${url.hostname}": they empty every table. Use a local database.`)
  }
  const name = url.pathname.replace(/^\//, '')
  if (!name.includes('test')) {
    throw new Error(`Refusing to run integration tests against database "${name}": the name must contain "test".`)
  }
  return url
}
