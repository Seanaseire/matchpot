import '@testing-library/jest-dom/vitest'

import { afterEach, beforeEach, vi } from 'vitest'

import { installDialog } from '../helpers/fakes/dialog'
import { resetNav } from '../helpers/navigation'

// next/font's loaders are replaced by Next's compiler at build time, so outside a build they
// are not functions. Stand in with what the compiler gives: a class name and a style.
vi.mock('next/font/google', () => ({
  Kaushan_Script: () => ({ className: 'font-kaushan-script', style: { fontFamily: 'Kaushan Script' } }),
}))

// next/navigation's hooks need Next's app router. Tests read and set tests/helpers/navigation.ts.
vi.mock('next/navigation', async () => (await import('../helpers/navigation')).navigationMock)

// Component tests run in jsdom (a `// @vitest-environment jsdom` line at the top of the file).
// The rest stay in Node, so only touch the DOM where there is one.
const dom = typeof document !== 'undefined'
if (dom) installDialog()

beforeEach(() => resetNav())

afterEach(async () => {
  if (!dom) return
  const { cleanup } = await import('@testing-library/react')
  cleanup()
})
