import path from 'node:path'

import { defineConfig } from 'vitest/config'

/**
 * Integration tests: a real Postgres, no mocks of our own code. `npm run test:integration`.
 *
 * They use their own database (TEST_DATABASE_URL, local only, the name must contain "test"),
 * created and migrated by the global setup. Run one file at a time in one process, because
 * the tests empty shared tables between them.
 */
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    name: 'integration',
    environment: 'node',
    include: ['tests/integration/**/*.test.{ts,tsx}'],
    globalSetup: ['tests/integration/global-setup.ts'],
    setupFiles: ['tests/integration/setup-env.ts', 'tests/integration/setup-next.ts'],
    // next-auth imports 'next/server' with no file extension, which plain Node ESM cannot
    // resolve. Vite resolves it when it processes the package.
    server: { deps: { inline: ['next-auth'] } },
    fileParallelism: false,
    pool: 'forks',
    maxWorkers: 1,
    testTimeout: 20_000,
  },
})
