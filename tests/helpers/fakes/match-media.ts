import { vi } from 'vitest'

/**
 * A stand-in for window.matchMedia with one switch: whether the screen is desktop width
 * (Tailwind's md, 48rem). `setDesktop` changes it and tells the listeners, as a resize would.
 */
let desktop = false
let reducedMotion = false
const listeners = new Set<() => void>()

export function installMatchMedia(isDesktop = false): void {
  desktop = isDesktop
  reducedMotion = false
  listeners.clear()
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return query.includes('48rem') ? desktop : query.includes('prefers-reduced-motion') ? reducedMotion : false
      },
      media: query,
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    })),
  )
}

export function setDesktop(isDesktop: boolean): void {
  desktop = isDesktop
  for (const fn of listeners) fn()
}

/** Switches the visitor's "reduce motion" setting. */
export function setReducedMotion(reduce: boolean): void {
  reducedMotion = reduce
}
