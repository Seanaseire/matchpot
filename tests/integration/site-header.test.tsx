import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { LegalPage } from '@/components/LegalPage'
import { SiteHeader } from '@/components/SiteHeader'
import { db } from '@/lib/db'

import { resetDatabase } from './db'
import { signedIn, signInAs } from './fixtures'
import { renderServer } from './server-render'

// The header reads the real session from the test database. Its client parts render as on the
// server; only Next's router hooks and fonts, which need a running Next app, are stand-ins.
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/explore',
  useRouter: () => ({ push: () => {} }),
}))
vi.mock('next/font/google', () => ({ Kaushan_Script: () => ({ className: 'font-kaushan-script' }) }))
vi.mock('@/server/actions/auth', () => ({ signOutAction: async () => {} }))

beforeEach(resetDatabase)
afterAll(() => db.$disconnect())

const desktop = (doc: Document) => doc.querySelectorAll('header')[1]!
const text = (el: Element) => el.textContent ?? ''
const hrefs = (el: Element) => [...el.querySelectorAll('nav a')].map((a) => a.getAttribute('href'))

describe('SiteHeader', () => {
  it('for a visitor: the public sections, search and Log in', async () => {
    await signInAs(null)
    const doc = await renderServer(<SiteHeader />)
    const header = desktop(doc)
    expect(hrefs(header)).toEqual(['/palette', '/explore'])
    expect(header.querySelector('nav a[aria-current="page"]')?.textContent).toBe('Explore')
    expect(header.querySelector('[role="combobox"]')).not.toBeNull()
    expect(header.querySelector('a[href="/login"]')?.textContent).toBe('Log in')
    // The phone header has its own menu.
    expect(doc.querySelectorAll('header')[0]!.querySelector('button[aria-label="Menu"]')).not.toBeNull()
  })

  it('for a new account: Finish signing up', async () => {
    await signedIn({ username: null })
    const header = desktop(await renderServer(<SiteHeader />))
    expect(header.querySelector('a[href="/welcome"]')?.textContent).toBe('Finish signing up')
    expect(hrefs(header)).toEqual(['/palette', '/explore'])
  })

  it('for an account: their sections and the account menu', async () => {
    await signedIn({ username: 'painter_one' })
    const header = desktop(await renderServer(<SiteHeader />))
    expect(hrefs(header)).toEqual(['/palette', '/explore', '/projects', '/collection'])
    expect(header.querySelector('button[aria-label="Account: painter_one"]')).not.toBeNull()
    expect(header.querySelector('a[href="/login"]')).toBeNull()
  })

  it('on the home page floats over the grid, without the small search', async () => {
    await signedIn({ username: 'boss', role: 'ADMIN' })
    const doc = await renderServer(<SiteHeader variant="overlay" />)
    expect(desktop(doc).className).not.toContain('border-b')
    expect(desktop(doc).querySelector('[role="combobox"]')).toBeNull()
    // Phones: no search icon on the home page, which has its own search.
    expect(doc.querySelectorAll('header')[0]!.querySelector('button[aria-label="Search paints"]')).toBeNull()
  })
})

describe('LegalPage', () => {
  it('has the header, the title, the date and the text', async () => {
    await signInAs(null)
    const doc = await renderServer(
      <LegalPage title="Terms" updated="18 December 2026">
        <p>Be kind.</p>
      </LegalPage>,
    )
    expect(doc.querySelectorAll('header')).toHaveLength(2)
    expect(text(doc.querySelector('h1')!)).toBe('Terms')
    expect(text(doc.querySelector('main')!)).toContain('Last updated 18 December 2026')
    expect(text(doc.querySelector('main')!)).toContain('Be kind.')
  })
})
