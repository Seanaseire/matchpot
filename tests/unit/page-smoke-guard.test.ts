import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { ROUTES } from '../e2e/routes'

// Pages are left out of the coverage measure because the end-to-end smoke test opens them. This
// fails when a page has no entry in its list (tests/e2e/routes.ts).

const APP = path.resolve(__dirname, '../../src/app')

const pages = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f)
    if (statSync(p).isDirectory()) return pages(p)
    return f === 'page.tsx' || f === 'not-found.tsx' ? [path.relative(APP, p).replace(/\\/g, '/')] : []
  })

describe('the smoke test', () => {
  const listed = new Set(ROUTES.map((r) => r.page))
  const found = pages(APP)

  it('finds the pages', () => {
    expect(found.length).toBeGreaterThan(20)
  })

  it.each(found)('opens %s', (page) => {
    expect(listed.has(page)).toBe(true)
  })

  it('lists no page that does not exist', () => {
    expect([...listed].filter((p) => !found.includes(p))).toEqual([])
  })
})
