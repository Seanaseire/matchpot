import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { escapeLike } from '@/lib/escape-like'

describe('escapeLike', () => {
  it('escapes the LIKE wildcards and the escape character, and leaves the rest', () => {
    expect(escapeLike('a_b%c\\d')).toBe('a\\_b\\%c\\\\d')
    expect(escapeLike('Death Korps')).toBe('Death Korps')
    expect(escapeLike('')).toBe('')
  })
})

describe('text searches in server code', () => {
  const root = path.resolve(__dirname, '../../src/server')
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = path.join(dir, f)
      return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []
    })

  it('pass typed text through escapeLike', () => {
    const raw = files(root).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .map((line, i) => ({ line, at: `${path.relative(root, file)}:${i + 1}` }))
        // `contains: x` where x is a plain name, not escapeLike(...) or a variable made by it.
        .filter(({ line }) => /\b(contains|startsWith|endsWith): (?!escapeLike\(|text\b)/.test(line))
        .map(({ at }) => at),
    )
    expect(raw).toEqual([])
  })
})
