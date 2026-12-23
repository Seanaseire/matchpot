import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import BrandPage, { generateMetadata } from '@/app/brands/[id]/page'
import { hexToLab } from '@/lib/colour/convert'
import { db } from '@/lib/db'

import { resetDatabase } from './db'
import { seedCatalogue, signInAs } from './fixtures'
import { renderServer } from './server-render'

// The page's header is the real one; only Next's router hooks and fonts, which need a running
// Next app, are stand-ins (as in site-header.test.tsx).
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/brands/citadel',
  useRouter: () => ({ push: () => {} }),
}))
vi.mock('next/font/google', () => ({ Kaushan_Script: () => ({ className: 'font-kaushan-script' }) }))
vi.mock('@/server/actions/auth', () => ({ signOutAction: async () => {} }))

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
  await signInAs(null)
})
afterAll(() => db.$disconnect())

const page = (id: string, query: { all?: string } = {}) =>
  renderServer(<BrandPage params={Promise.resolve({ id })} searchParams={Promise.resolve(query)} />)

/** Colours shown per range before "Show all", as in the page. */
const PREVIEW_PER_RANGE = 12

describe('the brand page', () => {
  it('lists the first colours of each range, each linking to its page', async () => {
    const doc = await page('citadel')
    expect(doc.querySelector('h1')?.textContent).toBe('Citadel')
    const count = await db.paint.count({ where: { brandId: 'citadel' } })
    expect(doc.querySelector('main p')?.textContent).toContain(`${count} ${count === 1 ? 'colour' : 'colours'}`)
    const links = [...doc.querySelectorAll('main section a[href^="/paints/"]')].map((a) => a.getAttribute('href'))
    expect(links).toContain('/paints/citadel-mephiston-red')
    expect(doc.querySelector('main section h2')?.textContent).toMatch(/\d+$/)
    // Each range shows at most the preview, however many colours the range holds.
    const perRange = [...doc.querySelectorAll('main section ul')].map((ul) => ul.querySelectorAll('li').length)
    expect(Math.max(...perRange)).toBeLessThanOrEqual(PREVIEW_PER_RANGE)
  })

  /**
   * The point of the cap is that the rest is not sent at all: a brand of 1,249 colours was about
   * half a megabyte of HTML. The seeded brand is smaller than the preview, so this adds enough
   * colours to one range to push it over.
   */
  it('sends only the preview until "Show all" is followed, then every colour', async () => {
    const extra = 15
    const range = await db.range.findFirstOrThrow({ where: { brandId: 'citadel', name: 'Base' } })
    await db.paint.createMany({
      data: Array.from({ length: extra }, (_, i) => {
        const hex = `#${i.toString(16).padStart(6, '0')}`
        const lab = hexToLab(hex)
        return {
          id: `citadel-extra-${i}`,
          brandId: 'citadel',
          rangeId: range.id,
          name: `Extra ${i}`,
          hex,
          labL: lab.L,
          labA: lab.a,
          labB: lab.b,
          type: 'paint',
          finish: 'matt',
          source: 'test',
        }
      }),
    })
    const inBase = await db.paint.count({ where: { brandId: 'citadel', rangeId: range.id } })
    expect(inBase).toBeGreaterThan(PREVIEW_PER_RANGE)
    const total = await db.paint.count({ where: { brandId: 'citadel' } })

    const capped = await page('citadel')
    const baseList = capped.querySelector('main section ul')!
    expect(baseList.querySelectorAll('li')).toHaveLength(PREVIEW_PER_RANGE)
    expect(capped.querySelectorAll('main section a[href^="/paints/"]').length).toBeLessThan(total)
    expect(capped.body.textContent).toContain(`Show all ${inBase} Base colours`)
    expect([...capped.querySelectorAll('main a')].map((a) => a.getAttribute('href'))).toContain('/brands/citadel?all=1#range-0')
    expect(capped.body.textContent).not.toContain('Show fewer')

    const all = await page('citadel', { all: '1' })
    expect(all.querySelectorAll('main section a[href^="/paints/"]')).toHaveLength(total)
    expect(all.body.textContent).not.toContain('Show all')
    expect(all.body.textContent).toContain('Show fewer')
    expect([...all.querySelectorAll('main a')].map((a) => a.getAttribute('href'))).toContain('/brands/citadel')
  })

  it('has a titled page for the brand, and none for an unknown one', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ id: 'vallejo' }) })).toEqual({ title: 'Vallejo paints' })
    expect(await generateMetadata({ params: Promise.resolve({ id: 'nope' }) })).toEqual({ title: 'Brand not found' })
    await expect(page('nope')).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/)
  })
})
