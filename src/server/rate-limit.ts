import 'server-only'

import { createHmac, randomInt } from 'node:crypto'
import { isIP } from 'node:net'

import { headers } from 'next/headers'

import { db } from '@/lib/db'

/** Fixed-window limits. They are deliberately generous enough for normal interactive use. */
export const RATE_LIMITS = {
  emailAddress: { limit: 3, windowSeconds: 15 * 60 },
  emailIp: { limit: 10, windowSeconds: 15 * 60 },
  searchIp: { limit: 120, windowSeconds: 60 },
  paletteIp: { limit: 30, windowSeconds: 60 },
  nearestIp: { limit: 120, windowSeconds: 60 },
  importAccount: { limit: 5, windowSeconds: 10 * 60 },
  importIp: { limit: 10, windowSeconds: 10 * 60 },
  reportAccount: { limit: 20, windowSeconds: 24 * 60 * 60 },
  reportIp: { limit: 60, windowSeconds: 24 * 60 * 60 },
} as const

export interface RateLimitRule {
  scope: string
  identity: string
  limit: number
  windowSeconds: number
}

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfter: number }

/**
 * Vercel supplies x-vercel-forwarded-for independently of any proxy in front of it. Outside
 * Vercel, production does not trust a caller-supplied forwarding header; a future host must add
 * an explicit trusted-proxy path rather than silently weakening this boundary.
 */
export function clientAddress(requestHeaders: Headers): string {
  const raw = process.env.VERCEL === '1'
    ? requestHeaders.get('x-vercel-forwarded-for')
    : process.env.NODE_ENV === 'production'
      ? null
      : requestHeaders.get('x-forwarded-for')
  const value = raw?.trim()
  if (!value || value.includes(',') || isIP(value) === 0) return 'unknown'
  return value
}

export async function currentClientAddress(): Promise<string> {
  return clientAddress(await headers())
}

function keyFor(scope: string, identity: string): string {
  const secret = process.env.AUTH_SECRET
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET is required for rate limiting.')
  const digest = createHmac('sha256', secret ?? 'matchpot-development-rate-limit').update(identity).digest('hex')
  return `${scope}:${digest}`
}

/** Takes one attempt from a distributed, database-backed fixed window. */
async function take(rule: RateLimitRule): Promise<RateLimitResult> {
  const key = keyFor(rule.scope, rule.identity)
  const rows = await db.$queryRaw<Array<{ count: number; resetAt: Date }>>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt", "updatedAt")
    VALUES (${key}, 1, CURRENT_TIMESTAMP + (${rule.windowSeconds} * INTERVAL '1 second'), CURRENT_TIMESTAMP)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "RateLimit"."resetAt" <= CURRENT_TIMESTAMP THEN 1
        ELSE LEAST("RateLimit"."count" + 1, ${rule.limit + 1})
      END,
      "resetAt" = CASE
        WHEN "RateLimit"."resetAt" <= CURRENT_TIMESTAMP
          THEN CURRENT_TIMESTAMP + (${rule.windowSeconds} * INTERVAL '1 second')
        ELSE "RateLimit"."resetAt"
      END,
      "updatedAt" = CURRENT_TIMESTAMP
    RETURNING "count", "resetAt"
  `
  const row = rows[0]!

  // Roughly one request in 256 clears old counters. The indexed delete is awaited because a
  // serverless function may stop as soon as its response is returned.
  if (randomInt(256) === 0) {
    await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } } })
  }

  if (row.count <= rule.limit) return { allowed: true }
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000)) }
}

/** All supplied dimensions must allow the request. Each dimension still records the attempt. */
export async function takeRateLimits(rules: readonly RateLimitRule[]): Promise<RateLimitResult> {
  const results = await Promise.all(rules.map(take))
  const denied = results.filter((r): r is Extract<RateLimitResult, { allowed: false }> => !r.allowed)
  if (denied.length === 0) return { allowed: true }
  return { allowed: false, retryAfter: Math.max(...denied.map((r) => r.retryAfter)) }
}

export function rateLimitResponse(result: Extract<RateLimitResult, { allowed: false }>): Response {
  return Response.json(
    { error: 'Too many requests. Try again later.' },
    { status: 429, headers: { 'Cache-Control': 'private, no-store', 'Retry-After': String(result.retryAfter) } },
  )
}

export function rateLimitMessage(result: Extract<RateLimitResult, { allowed: false }>): string {
  const minutes = Math.max(1, Math.ceil(result.retryAfter / 60))
  return `Too many requests. Try again in ${minutes === 1 ? 'a minute' : `${minutes} minutes`}.`
}
