import { testDatabaseUrl } from './test-database'

// Points Prisma at the test database before any app module loads: src/lib/db.ts reads
// DATABASE_URL when it is first imported, so this has to be a setup file.
process.env.DATABASE_URL = testDatabaseUrl().href

// Auth.js, with fixed test values so the tests do not depend on .env.local. No Resend key:
// sign-in links are recorded instead of emailed, as in development.
process.env.AUTH_SECRET = 'integration-test-secret-integration-test-secret'
process.env.AUTH_URL = 'http://localhost:3000'
process.env.AUTH_TRUST_HOST = 'true'
delete process.env.AUTH_RESEND_KEY
delete process.env.AUTH_GOOGLE_ID
delete process.env.AUTH_GOOGLE_SECRET
process.env.EMAIL_FROM = 'Matchpot <noreply@example.com>'
