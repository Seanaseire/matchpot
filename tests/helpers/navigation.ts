import { vi } from 'vitest'

/**
 * A stand-in for next/navigation's hooks, which need Next's app router around them. Tests set
 * the path and query here and check the router calls. setup-dom.ts installs it and resets it
 * before each test.
 */
export const nav = {
  pathname: '/',
  search: new URLSearchParams(),
  router: {
    push: vi.fn<(href: string, options?: { scroll?: boolean }) => void>(),
    replace: vi.fn<(href: string, options?: { scroll?: boolean }) => void>(),
    refresh: vi.fn<() => void>(),
    back: vi.fn<() => void>(),
    forward: vi.fn<() => void>(),
    prefetch: vi.fn<(href: string) => void>(),
  },
}

export function resetNav(pathname = '/', search = ''): void {
  nav.pathname = pathname
  nav.search = new URLSearchParams(search)
  for (const fn of Object.values(nav.router)) fn.mockReset()
}

export const navigationMock = {
  usePathname: () => nav.pathname,
  useSearchParams: () => nav.search,
  useRouter: () => nav.router,
}
