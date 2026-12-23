// Prisma's `contains`, `startsWith` and `endsWith` become SQL LIKE patterns without escaping, so
// in typed text `%` matches anything and `_` any one character. So does `equals` with
// `mode: 'insensitive'`, which Prisma compiles to ILIKE rather than `=`. Escape them (and the
// escape character, a backslash, which is Postgres's default) before passing user text in. Pure.

export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`)
}
