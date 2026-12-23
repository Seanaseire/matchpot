import { describe, expect, it } from 'vitest'

import { createVersionedCache } from '@/lib/versioned-cache'

function setup(opts: { version?: string } = {}) {
  let time = 0
  let version = opts.version ?? 'v1'
  let failVersion = false
  const calls = { version: 0, value: 0 }
  const cache = createVersionedCache({
    loadVersion: async () => {
      calls.version++
      if (failVersion) throw new Error('database down')
      return version
    },
    loadValue: async () => {
      calls.value++
      return `value for ${version} (load ${calls.value})`
    },
    checkEveryMs: 1000,
    now: () => time,
  })
  return {
    cache,
    calls,
    advance: (ms: number) => (time += ms),
    setVersion: (v: string) => (version = v),
    setFailing: (f: boolean) => (failVersion = f),
  }
}

describe('createVersionedCache', () => {
  it('loads once, then serves from memory until the check is due', async () => {
    const t = setup()
    expect(await t.cache.get()).toBe('value for v1 (load 1)')
    t.advance(500)
    expect(await t.cache.get()).toBe('value for v1 (load 1)')
    expect(t.calls).toEqual({ version: 1, value: 1 })
  })

  it('checks the version when due, and does not reload if it is unchanged', async () => {
    const t = setup()
    await t.cache.get()
    t.advance(1500)
    expect(await t.cache.get()).toBe('value for v1 (load 1)')
    expect(t.calls).toEqual({ version: 2, value: 1 })
    // The check resets the clock.
    t.advance(500)
    await t.cache.get()
    expect(t.calls.version).toBe(2)
  })

  it('checks the version once exactly the interval has passed', async () => {
    const t = setup()
    await t.cache.get()
    t.advance(999)
    await t.cache.get()
    expect(t.calls.version).toBe(1)
    t.advance(1)
    await t.cache.get()
    expect(t.calls.version).toBe(2)
  })

  it('reloads when the version changes', async () => {
    const t = setup()
    await t.cache.get()
    t.setVersion('v2')
    t.advance(1500)
    expect(await t.cache.get()).toBe('value for v2 (load 2)')
    expect(t.calls).toEqual({ version: 2, value: 2 })
  })

  it('shares one load between requests that arrive together', async () => {
    const t = setup()
    const [a, b, c] = await Promise.all([t.cache.get(), t.cache.get(), t.cache.get()])
    expect(new Set([a, b, c]).size).toBe(1)
    expect(t.calls).toEqual({ version: 1, value: 1 })
  })

  it('keeps serving the last value if a check fails, and retries next time', async () => {
    const t = setup()
    await t.cache.get()
    t.setFailing(true)
    t.advance(1500)
    expect(await t.cache.get()).toBe('value for v1 (load 1)')
    t.setFailing(false)
    t.setVersion('v2')
    expect(await t.cache.get()).toBe('value for v2 (load 2)')
  })

  it('checks again straight away after expire', async () => {
    const t = setup()
    await t.cache.get()
    t.setVersion('v2')
    t.cache.expire()
    expect(await t.cache.get()).toBe('value for v2 (load 2)')
  })

  it('throws if the very first load fails, and can recover after', async () => {
    const t = setup()
    t.setFailing(true)
    await expect(t.cache.get()).rejects.toThrow('database down')
    t.setFailing(false)
    expect(await t.cache.get()).toBe('value for v1 (load 1)')
  })
})
