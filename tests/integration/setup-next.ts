import { beforeEach, vi } from 'vitest'

import { cookieHeader, request, resetRequest } from './request'

// Stand-ins for the parts of Next.js that only work inside a real request. Everything else
// (redirect, notFound, Auth.js, Prisma) is the real thing. See request.ts.

vi.mock('server-only', () => ({}))

/** As Next's do, these throw when called outside a request (`request.outside`). */
function inRequest(name: string): void {
  if (request.outside) throw new Error(`\`${name}\` was called outside a request scope.`)
}

vi.mock('next/headers', () => ({
  headers: async () => {
    inRequest('headers')
    return new Headers({ cookie: cookieHeader(), host: 'localhost:3000' })
  },
  cookies: async () => {
    inRequest('cookies')
    return {
      get: (name: string) => (request.cookies.has(name) ? { name, value: request.cookies.get(name)! } : undefined),
      getAll: () => [...request.cookies].map(([name, value]) => ({ name, value })),
      has: (name: string) => request.cookies.has(name),
      set: (name: string | { name: string; value: string }, value?: string) => {
        const c = typeof name === 'string' ? { name, value: value ?? '' } : name
        // Auth.js clears a cookie by setting it empty and expired.
        if (c.value) request.cookies.set(c.name, c.value)
        else request.cookies.delete(c.name)
      },
      delete: (name: string) => request.cookies.delete(name),
    }
  },
}))

// Recorded, so tests can check which pages an action refreshes.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

// `connection()` refuses to run outside a request. In a request it resolves at once.
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  connection: async () => {},
}))

beforeEach(resetRequest)
