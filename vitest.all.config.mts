import { defineConfig } from 'vitest/config'

/**
 * Both suites in one run with one merged coverage report: `npm run test:coverage:all`.
 * Needs Docker (the integration project uses a real Postgres), so it is not part of
 * `npm run verify`; run `npm run verify:all` before a push.
 *
 * Coverage floors are pinned just below the measured result. A change that leaves a meaningful
 * path untested should add a test rather than lower them without explanation.
 */
export default defineConfig({
  test: {
    projects: ['vitest.config.mts', 'vitest.integration.config.mts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      // Pages, layouts and the not-found page only fit parts together. Browser smoke tests
      // cover them instead. fonts.ts consists of next/font loader calls run by Next's compiler.
      exclude: ['src/**/*.d.ts', 'src/types/**', 'src/app/**/page.tsx', 'src/app/**/layout.tsx', 'src/app/**/not-found.tsx', 'src/app/fonts.ts'],
      reportsDirectory: 'coverage-all',
      reporter: ['text-summary', 'html', 'json-summary'],
      thresholds: { statements: 99, lines: 99, functions: 99, branches: 98 },
    },
  },
})
