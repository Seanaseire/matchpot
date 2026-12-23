import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// Guards that read the source. Server actions are public endpoints, so each must be tested,
// and each admin action must check the role before doing anything.

const ACTIONS = path.resolve(__dirname, '../../src/server/actions')
const INTEGRATION = path.resolve(__dirname, '../integration')

// Line endings are normalised, because a Windows checkout has CRLF and the patterns expect \n.
const read = (dir: string, file: string) => readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')
const actionFiles = readdirSync(ACTIONS).filter((f) => f.endsWith('.ts'))

/** Exported async functions in a file, with their bodies. */
function exportedActions(source: string): Array<{ name: string; body: string }> {
  const found: Array<{ name: string; body: string }> = []
  const re = /^export async function (\w+)\([\s\S]*?\)(?:: [^\n]*)? \{\n([\s\S]*?)^\}/gm
  for (const m of source.matchAll(re)) found.push({ name: m[1]!, body: m[2]! })
  return found
}

describe('server actions', () => {
  const tests = readdirSync(INTEGRATION)
    .filter((f) => /\.test\.tsx?$/.test(f))
    .map((f) => read(INTEGRATION, f))
    .join('\n')

  it('are all found by this guard', () => {
    const names = actionFiles.flatMap((f) => exportedActions(read(ACTIONS, f)).map((a) => a.name))
    // Every `export async function` in the folder, counted another way.
    const count = actionFiles.reduce((n, f) => n + (read(ACTIONS, f).match(/^export async function /gm)?.length ?? 0), 0)
    expect(names).toHaveLength(count)
    expect(count).toBeGreaterThan(30)
  })

  it.each(actionFiles)('in %s each have an integration test that calls them', (file) => {
    const untested = exportedActions(read(ACTIONS, file))
      .map((a) => a.name)
      .filter((name) => !new RegExp(`\\b${name}\\(`).test(tests) && !new RegExp(`\\b${name}\\b[,)]`).test(tests))
    expect(untested).toEqual([])
  })

  it('in admin.ts each check for an admin before anything else', () => {
    const notFirst = exportedActions(read(ACTIONS, 'admin.ts'))
      .filter((a) => !/^\s*(const me = await adminId\(\)\n\s*if \(!me\)|if \(!\(await adminId\(\)\)\))/.test(a.body))
      .map((a) => a.name)
    expect(notFirst).toEqual([])
  })

  it('outside auth.ts each read the session before anything else', () => {
    const files = actionFiles.filter((f) => f !== 'auth.ts' && f !== 'admin.ts')
    const notFirst = files.flatMap((f) =>
      exportedActions(read(ACTIONS, f))
        // A wrapper that calls another action (setUsernameAction) inherits its check.
        .filter((a) => !/^\s*(const (userId|session) = await (accountId|auth)\(\)|if \(!\(await accountId\(\)\)\)|const result = await \w+\()/.test(a.body))
        .map((a) => `${f}: ${a.name}`),
    )
    expect(notFirst).toEqual([])
  })
})
