import { randomUUID } from 'node:crypto'

import type { User } from '@prisma/client'

import { hexToLab } from '@/lib/colour/convert'
import { db } from '@/lib/db'
import { recheckCatalogue } from '@/server/queries/paints'

import { request } from './request'

/** Auth.js's session cookie name over plain http (AUTH_URL is http://localhost:3000). */
export const SESSION_COOKIE = 'authjs.session-token'

let n = 0

/** A user. With a username by default (a full account); `username: null` is a new account. */
export async function makeUser(over: { username?: string | null; role?: 'USER' | 'ADMIN'; email?: string } = {}): Promise<User> {
  n++
  return db.user.create({
    data: {
      email: over.email ?? `user${n}-${randomUUID().slice(0, 8)}@example.com`,
      username: over.username === undefined ? `user_${n}_${randomUUID().slice(0, 6)}` : over.username,
      role: over.role ?? 'USER',
    },
  })
}

/** Makes the next server calls come from this user, with a real Session row. `null` signs out. */
export async function signInAs(user: User | null): Promise<void> {
  request.cookies.delete(SESSION_COOKIE)
  if (!user) return
  const token = randomUUID()
  await db.session.create({ data: { sessionToken: token, userId: user.id, expires: new Date(Date.now() + 86_400_000) } })
  request.cookies.set(SESSION_COOKIE, token)
}

/** A user, signed in. */
export async function signedIn(over: Parameters<typeof makeUser>[0] = {}): Promise<User> {
  const user = await makeUser(over)
  await signInAs(user)
  return user
}

/**
 * What a call to Next's `redirect()` or `notFound()` threw: "redirect /path" or "not found".
 * Fails the test if the call returned instead, or threw anything else.
 */
export async function navigation(call: () => Promise<unknown>): Promise<string> {
  try {
    await call()
  } catch (error) {
    const digest = String((error as { digest?: unknown })?.digest ?? '')
    if (digest.startsWith('NEXT_REDIRECT;')) return `redirect ${digest.split(';')[2]}`
    if (digest === 'NEXT_HTTP_ERROR_FALLBACK;404') return 'not found'
    throw error
  }
  throw new Error('Expected a redirect or not-found, but the call returned.')
}

interface SeedPaint {
  id: string
  brandId: string
  name: string
  hex: string
  code?: string | null
  range?: string | null
  type?: string | null
  finish?: string | null
}

/** Two brands and a handful of paints around the colour wheel, so complements and matches exist. */
export const PAINTS: SeedPaint[] = [
  { id: 'citadel-mephiston-red', brandId: 'citadel', name: 'Mephiston Red', hex: '#9A1115', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-caliban-green', brandId: 'citadel', name: 'Caliban Green', hex: '#00401F', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-macragge-blue', brandId: 'citadel', name: 'Macragge Blue', hex: '#0D407F', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-averland-sunset', brandId: 'citadel', name: 'Averland Sunset', hex: '#FBB81C', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-nuln-oil', brandId: 'citadel', name: 'Nuln Oil', hex: '#14100E', range: 'Shade', type: 'wash', finish: 'gloss' },
  { id: 'vallejo-70-957', brandId: 'vallejo', name: 'Flat Red', hex: '#9B1B1E', code: '70.957', range: 'Model Color', type: 'paint', finish: 'matt' },
  { id: 'vallejo-70-891', brandId: 'vallejo', name: 'Intermediate Green', hex: '#2B6E3C', code: '70.891', range: 'Model Color', type: 'paint', finish: 'matt' },
  { id: 'vallejo-70-899', brandId: 'vallejo', name: 'Dark Prussian Blue', hex: '#1D3A55', code: '70.899', range: 'Model Color', type: 'paint', finish: 'matt' },
]

/** Seeds the brands and paints above, and makes the catalogue cache reload them. */
export async function seedCatalogue(paints: SeedPaint[] = PAINTS): Promise<void> {
  await db.brand.createMany({
    data: [
      { id: 'citadel', name: 'Citadel', aliases: ['Games Workshop', 'GW'] },
      { id: 'vallejo', name: 'Vallejo', aliases: [] },
    ],
    skipDuplicates: true,
  })
  const ranges = new Map<string, number>()
  for (const p of paints) {
    if (!p.range || ranges.has(`${p.brandId}|${p.range}`)) continue
    const r = await db.range.upsert({ where: { brandId_name: { brandId: p.brandId, name: p.range } }, create: { brandId: p.brandId, name: p.range }, update: {} })
    ranges.set(`${p.brandId}|${p.range}`, r.id)
  }
  await db.paint.createMany({
    data: paints.map((p) => {
      const lab = hexToLab(p.hex)
      return {
        id: p.id,
        brandId: p.brandId,
        rangeId: p.range ? ranges.get(`${p.brandId}|${p.range}`)! : null,
        name: p.name,
        code: p.code ?? null,
        hex: p.hex,
        labL: lab.L,
        labA: lab.a,
        labB: lab.b,
        type: p.type ?? null,
        finish: p.finish ?? null,
        source: 'test',
      }
    }),
  })
  recheckCatalogue()
}
