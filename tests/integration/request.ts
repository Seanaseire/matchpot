import { revalidatePath } from 'next/cache'
import { vi } from 'vitest'

/**
 * The request the server code thinks it is in. Next's `headers()` and `cookies()` only work
 * inside a real request, so setup-next.ts replaces them with these. Auth.js reads the session
 * cookie from `headers()` and sets or clears cookies through `cookies()`, so with a real Session
 * row in the test database, `auth()` runs for real.
 */
export const request = {
  cookies: new Map<string, string>(),
  /** When true, `headers()` and `cookies()` throw, as Next's do outside a request. */
  outside: false,
}

/** The cookies as a Cookie header. */
export function cookieHeader(): string {
  return [...request.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
}

/** Every path revalidated since the last reset, as `[path]` or `[path, type]`. */
export function revalidated(): unknown[][] {
  return vi.mocked(revalidatePath).mock.calls
}

export function resetRequest(): void {
  request.cookies.clear()
  request.outside = false
  vi.mocked(revalidatePath).mockClear()
}
