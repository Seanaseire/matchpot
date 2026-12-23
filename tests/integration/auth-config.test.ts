import { afterEach, describe, expect, it, vi } from 'vitest'

import { db } from '@/lib/db'

import { resetDatabase } from './db'
import { makeUser, navigation } from './fixtures'

// src/lib/auth.ts reads its settings once, when it is first imported. Each test sets the
// environment, then imports a fresh copy (with the actions that use it).

async function load(env: Record<string, string | undefined>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  const auth = await import('@/lib/auth')
  const actions = await import('@/server/actions/auth')
  return { ...auth, ...actions }
}

const form = (email: string) => {
  const f = new FormData()
  f.set('email', email)
  return f
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('sign-in settings', () => {
  it('in development, with nothing set up: email links are printed, Google is off', async () => {
    const a = await load({ AUTH_RESEND_KEY: '', AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '', EMAIL_FROM: 'not an address' })
    expect({ email: a.isEmailEnabled, google: a.isGoogleEnabled, any: a.isLoginAvailable }).toEqual({ email: true, google: false, any: true })
    expect(a.authConfig.providers.map((p) => (typeof p === 'function' ? p().id : p.id))).toEqual(['resend'])
  })

  it('in production without a Resend key or Google, nobody can log in, and the email action refuses', async () => {
    const a = await load({ NODE_ENV: 'production', AUTH_RESEND_KEY: '', AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '' })
    expect({ email: a.isEmailEnabled, google: a.isGoogleEnabled, any: a.isLoginAvailable }).toEqual({ email: false, google: false, any: false })
    expect(await navigation(() => a.signInWithEmail(form('someone@example.com')))).toBe('redirect /login')
  })

  it('offers Google only when both its id and secret are set', async () => {
    expect((await load({ AUTH_GOOGLE_ID: 'id', AUTH_GOOGLE_SECRET: '' })).isGoogleEnabled).toBe(false)
    const a = await load({ NODE_ENV: 'production', AUTH_RESEND_KEY: '', AUTH_GOOGLE_ID: 'id', AUTH_GOOGLE_SECRET: 'secret' })
    expect({ email: a.isEmailEnabled, google: a.isGoogleEnabled, any: a.isLoginAvailable }).toEqual({ email: false, google: true, any: true })
    expect(a.authConfig.providers.map((p) => (typeof p === 'function' ? p().id : p.id))).toEqual(['resend', 'google'])
  })

  it('reports a Google sign-in that fails, back on the log-in page', async () => {
    const a = await load({ AUTH_GOOGLE_ID: 'id', AUTH_GOOGLE_SECRET: 'secret' })
    // Google's discovery document cannot be fetched.
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))))
    expect(await navigation(a.signInWithGoogle)).toBe('redirect http://localhost:3000/login?error=Configuration')
  })

  it('stops at start-up when real email is set up with a bad sender', async () => {
    await expect(load({ AUTH_RESEND_KEY: 're_test', EMAIL_FROM: 'not an address' })).rejects.toThrow(/^Sign-in email is not configured: /)
  })

  it('sends real email through Resend when a key is set', async () => {
    await resetDatabase()
    const a = await load({ AUTH_RESEND_KEY: 're_test', EMAIL_FROM: 'Matchpot <noreply@matchpot.io>' })
    expect(a.isEmailEnabled).toBe(true)
    const sent = vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(async () => Response.json({ id: 'email-1' }))
    vi.stubGlobal('fetch', sent)
    expect(await navigation(() => a.signInWithEmail(form('someone@example.com')))).toBe('redirect /login/check-email')
    const [url, init] = sent.mock.calls.find(([u]) => String(u).includes('resend.com'))!
    expect(String(url)).toBe('https://api.resend.com/emails')
    expect(JSON.parse(String(init?.body))).toMatchObject({ from: 'Matchpot <noreply@matchpot.io>', to: 'someone@example.com' })
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer re_test')
  })

  it('limits email verification requests inside Auth.js, including direct provider requests', async () => {
    await resetDatabase()
    const a = await load({ AUTH_RESEND_KEY: '', AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '' })
    const check = (email: string) => a.authConfig.callbacks!.signIn!({
      user: { email },
      account: { type: 'email' },
      email: { verificationRequest: true },
    } as never)
    expect(await check('limited@example.com')).toBe(true)
    expect(await check('limited@example.com')).toBe(true)
    expect(await check('limited@example.com')).toBe(true)
    expect(await check('limited@example.com')).toBe(false)
    expect(await check('other@example.com')).toBe(true)
  })
})

describe('disabled accounts', () => {
  const signIn = (a: Awaited<ReturnType<typeof load>>, email: string | null | undefined) =>
    a.authConfig.callbacks!.signIn!({ user: { email }, account: null } as never)

  it('are refused at sign-in, whatever the case of the email, and others are not', async () => {
    await resetDatabase()
    await makeUser({ email: 'Blocked@Example.com' })
    await db.user.updateMany({ where: { email: 'Blocked@Example.com' }, data: { disabledAt: new Date() } })
    await makeUser({ email: 'fine@example.com' })
    const a = await load({ AUTH_RESEND_KEY: '', AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '' })
    expect(await signIn(a, 'blocked@example.com')).toBe(false)
    expect(await signIn(a, 'Blocked@Example.com')).toBe(false)
    expect(await signIn(a, 'fine@example.com')).toBe(true)
    expect(await signIn(a, 'new-person@example.com')).toBe(true)
    expect(await signIn(a, null)).toBe(true)
  })
})

describe('provider and session settings', () => {
  it('prints a sign-in link, in full, when no Resend key is set', async () => {
    await resetDatabase()
    const a = await load({ AUTH_RESEND_KEY: '', AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '' })
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      expect(await navigation(() => a.signInWithEmail(form('printed@example.com')))).toBe('redirect /login/check-email')
      expect(log).toHaveBeenCalledOnce()
      const output = String(log.mock.calls[0]![0])
      expect(output).toContain('Matchpot sign-in link')
      expect(output).toContain('to:  printed@example.com')
      expect(output).toContain('http://localhost:3000/api/auth/callback/resend?')
      expect(output).toContain('No AUTH_RESEND_KEY is set, so the link is printed instead of emailed.')
    } finally {
      log.mockRestore()
    }
  })

  it('does not print anything when a Resend key is set', async () => {
    const a = await load({ AUTH_RESEND_KEY: 're_test', EMAIL_FROM: 'Matchpot <noreply@matchpot.io>' })
    const provider = a.authConfig.providers[0] as { options: { sendVerificationRequest?: unknown } }
    expect(provider.options.sendVerificationRequest).toBeUndefined()
  })

  it('hands Google its id and secret', async () => {
    const a = await load({ AUTH_GOOGLE_ID: 'the-id', AUTH_GOOGLE_SECRET: 'the-secret' })
    const google = a.authConfig.providers[1] as { options: { clientId: string; clientSecret: string } }
    expect(google.options).toEqual({ clientId: 'the-id', clientSecret: 'the-secret' })
  })

  it('keeps sessions in the database and sends Auth.js pages to ours', async () => {
    const a = await load({})
    expect(a.authConfig.session).toEqual({ strategy: 'database' })
    expect(a.authConfig.pages).toEqual({ signIn: '/login', verifyRequest: '/login/check-email', error: '/login' })
  })
})
