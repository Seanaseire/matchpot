import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// Route handlers are public endpoints, so each must be imported and called by an
// integration test. Fails when a new route.ts has none.

const APP = path.resolve(__dirname, '../../src/app')
const INTEGRATION = path.resolve(__dirname, '../integration')

const routes = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f)
    return statSync(p).isDirectory() ? routes(p) : f === 'route.ts' ? [p] : []
  })

describe('route handlers', () => {
  const tests = readdirSync(INTEGRATION)
    .filter((f) => /\.test\.tsx?$/.test(f))
    .map((f) => readFileSync(path.join(INTEGRATION, f), 'utf8'))
    .join('\n')
  const found = routes(APP).map((p) => `@/app/${path.relative(APP, path.dirname(p)).replace(/\\/g, '/')}/route`)

  it('are all found', () => {
    expect(found.length).toBeGreaterThanOrEqual(5)
  })

  it.each(found)('%s is imported by an integration test', (route) => {
    expect(tests).toContain(`from '${route}'`)
  })
})
