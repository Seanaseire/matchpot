// Keeps one loaded value in memory and reloads it only when its version changes. Pure: the
// loaders and the clock are passed in, so it can be tested without a database.
//
// A request takes the cached value straight away when it was checked within `checkEveryMs`.
// Otherwise it first asks for the version (meant to be a very cheap query) and reloads the
// value only if the version differs. Concurrent requests share one check and one load.

export interface VersionedCacheOptions<T> {
  /** Cheap: returns a string that changes whenever the value would. */
  loadVersion: () => Promise<string>
  /** Expensive: loads the value itself. */
  loadValue: () => Promise<T>
  checkEveryMs: number
  now?: () => number
}

export function createVersionedCache<T>({ loadVersion, loadValue, checkEveryMs, now = Date.now }: VersionedCacheOptions<T>) {
  let current: { value: T; version: string; checkedAt: number } | null = null
  let pending: Promise<T> | null = null

  async function load(): Promise<T> {
    const version = await loadVersion()
    if (current && current.version === version) {
      current.checkedAt = now()
      return current.value
    }
    // Read the version before the value, so a change during the load is caught next time.
    const value = await loadValue()
    current = { value, version, checkedAt: now() }
    return value
  }

  // On a failure, keep serving the last good value if there is one, and try again on the next
  // request. Either way the next request may start a new check.
  const refresh = (): Promise<T> =>
    load()
      .catch((error: unknown) => {
        if (current) return current.value
        throw error
      })
      .finally(() => {
        pending = null
      })

  return {
    get(): Promise<T> {
      if (current && now() - current.checkedAt < checkEveryMs) return Promise.resolve(current.value)
      pending ??= refresh()
      return pending
    },
    /** Makes the next `get` check the version, for when this process just changed the data. */
    expire(): void {
      if (current) current.checkedAt = -Infinity
    },
  }
}
