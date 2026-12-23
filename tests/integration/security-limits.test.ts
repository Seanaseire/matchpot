import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/lib/db'
import { clientAddress, rateLimitResponse, takeRateLimits } from '@/server/rate-limit'

import { resetDatabase } from './db'

beforeEach(resetDatabase)
afterEach(() => vi.unstubAllEnvs())
afterAll(() => db.$disconnect())

describe('database rate limits', () => {
  it('allows exactly the limit under concurrency and saturates the counter', async () => {
    const rule = { scope: 'test', identity: 'same caller', limit: 3, windowSeconds: 60 }
    const results = await Promise.all(Array.from({ length: 10 }, () => takeRateLimits([rule])))
    expect(results.filter((r) => r.allowed)).toHaveLength(3)
    expect(results.filter((r) => !r.allowed)).toHaveLength(7)
    expect(await db.rateLimit.findFirstOrThrow({ select: { count: true } })).toEqual({ count: 4 })
  })

  it('starts a fresh window after the database reset time', async () => {
    const rule = { scope: 'test', identity: 'one caller', limit: 1, windowSeconds: 60 }
    expect((await takeRateLimits([rule])).allowed).toBe(true)
    expect((await takeRateLimits([rule])).allowed).toBe(false)
    await db.rateLimit.updateMany({ data: { resetAt: new Date(Date.now() - 1000) } })
    expect(await takeRateLimits([rule])).toEqual({ allowed: true })
    expect(await db.rateLimit.findFirstOrThrow({ select: { count: true } })).toEqual({ count: 1 })
  })

  it('keeps scopes and identities separate', async () => {
    const rule = { limit: 1, windowSeconds: 60 }
    expect((await takeRateLimits([{ ...rule, scope: 'a', identity: 'one' }])).allowed).toBe(true)
    expect((await takeRateLimits([{ ...rule, scope: 'a', identity: 'two' }])).allowed).toBe(true)
    expect((await takeRateLimits([{ ...rule, scope: 'b', identity: 'one' }])).allowed).toBe(true)
    expect(await db.rateLimit.count()).toBe(3)
  })

  it('returns a non-cacheable 429 with Retry-After', async () => {
    const response = rateLimitResponse({ allowed: false, retryAfter: 17 })
    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('17')
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(await response.json()).toEqual({ error: 'Too many requests. Try again later.' })
  })
})

describe('client address trust', () => {
  it('uses only Vercel’s independent forwarding header in production', () => {
    vi.stubEnv('VERCEL', '1')
    const headers = new Headers({ 'x-vercel-forwarded-for': '203.0.113.7', 'x-forwarded-for': '198.51.100.9' })
    expect(clientAddress(headers)).toBe('203.0.113.7')
  })

  it('rejects malformed, chained and spoofable production values', () => {
    vi.stubEnv('VERCEL', '1')
    expect(clientAddress(new Headers({ 'x-vercel-forwarded-for': '203.0.113.7, 198.51.100.9' }))).toBe('unknown')
    expect(clientAddress(new Headers({ 'x-vercel-forwarded-for': 'not-an-ip' }))).toBe('unknown')
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(clientAddress(new Headers({ 'x-forwarded-for': '203.0.113.7' }))).toBe('unknown')
  })

  it('accepts an injected forwarding address in tests and local development', () => {
    vi.stubEnv('VERCEL', '')
    vi.stubEnv('NODE_ENV', 'test')
    expect(clientAddress(new Headers({ 'x-forwarded-for': '2001:db8::1' }))).toBe('2001:db8::1')
  })
})
