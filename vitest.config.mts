import path from 'node:path'

import { defineConfig } from 'vitest/config'

/**
 * Unit tests: no database, no Docker. `npm test`, and part of `npm run verify`.
 *
 * Node by default. Component tests (`.test.tsx`) opt into jsdom with a
 * `// @vitest-environment jsdom` line at the top of the file.
 *
 * Integration tests (real Postgres) have their own config, and `vitest.all.config.mts` runs
 * both with one merged coverage report.
 */
export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    name: 'unit',
    environment: 'node',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    exclude: ['tests/integration/**', 'tests/e2e/**'],
    setupFiles: ['tests/unit/setup-dom.ts'],
    // `npm run test:coverage`: unit tests only, a quick look. The real floors are in
    // vitest.all.config.mts, which counts what the integration tests cover too.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/types/**'],
      reportsDirectory: 'coverage',
      reporter: ['text-summary', 'html', 'json-summary'],
    },
  },
})
