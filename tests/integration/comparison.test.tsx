import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { Comparison } from '@/components/Comparison'
import { hexToLab } from '@/lib/colour/convert'
import { lchToLab } from '@/lib/colour/harmony'
import type { Match } from '@/lib/colour/match'
import { db } from '@/lib/db'
import type { SearchablePaint } from '@/lib/search'

import { resetDatabase } from './db'
import { signInAs } from './fixtures'
import { renderServer } from './server-render'

// The paint and colour pages' body. It includes the site header (a server component), so it is
// rendered here as the server renders it. Router hooks and fonts need a running Next app.
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => '/paints/citadel-red',
  useRouter: () => ({ push: () => {} }),
}))
vi.mock('next/font/google', () => ({ Kaushan_Script: () => ({ className: 'font-kaushan-script' }) }))
vi.mock('@/server/actions/auth', () => ({ signOutAction: async () => {} }))

beforeAll(async () => {
  await resetDatabase()
  await signInAs(null)
})
afterAll(() => db.$disconnect())

const paint = (id: string, name: string, over: Partial<SearchablePaint> = {}): SearchablePaint => ({
  id, name, brand: 'vallejo', brandName: 'Vallejo', brandAliases: [], range: 'Model Color', code: '70.957', hex: '#9B1B1E', finish: 'matt', type: 'paint', containers: [], lab: hexToLab('#9B1B1E'), ...over,
})
const match = (p: SearchablePaint, distance: number): Match => ({ paint: p, distance })

const base = {
  hex: '#9A1115',
  title: 'Mephiston Red',
  details: [{ label: 'Code', value: 'none' }],
  result: { exact: [], close: [] },
  closeTotal: 0,
  brands: [],
  activeBrand: null,
  basePath: '/paints/citadel-red',
  harmonies: null,
  paletteLink: '/palette?from=citadel-red',
  owned: null,
  ownedOnly: false,
  ownedCount: null,
  kinds: [],
  activeKind: null,
}
const rows = (doc: Document) => [...doc.querySelectorAll('section[aria-labelledby="matches-title"] li')]
const text = (el: Element | null | undefined) => el?.textContent ?? ''

describe('Comparison', () => {
  it('shows the paint, its details and actions, and the matches with exact ones first', async () => {
    const exact = match(paint('v-red', 'Flat Red'), 1.2)
    const close = match(paint('t-red', 'Hull Red', { brand: 'tamiya', brandName: 'Tamiya', code: null, range: null, finish: 'gloss', type: 'contrast' }), 4.4)
    const doc = await renderServer(
      <Comparison
        {...base}
        subtitle="Citadel · Base"
        symbols={{ type: 'paint', finish: 'metallic' }}
        result={{ exact: [exact], close: [close] }}
        closeTotal={31}
        brands={[{ id: 'vallejo', name: 'Vallejo', count: 1 }, { id: 'tamiya', name: 'Tamiya', count: 30 }]}
        actions={<button type="button">Add to collection</button>}
        owned={new Set(['t-red'])}
        ownedCount={1}
        kinds={['metallic', 'no-metallic']}
      />,
    )
    const panel = doc.querySelector('section[aria-labelledby="paint-title"]') as HTMLElement
    expect(text(panel.querySelector('h1'))).toBe('Mephiston RedMetallic')
    expect(panel.getAttribute('style')).not.toContain('linear-gradient')
    expect(text(panel)).toContain('Citadel · Base')
    expect(text(panel.querySelector('dl'))).toBe('Codenone')
    expect(panel.querySelector('a[href="/palette?from=citadel-red"]')?.textContent).toContain('Make a palette')
    expect(text(panel)).toContain('Add to collection')

    const [first, second] = rows(doc)
    expect(text(first)).toContain('Exact match')
    expect(text(first)).toContain('Vallejo · 70.957 · Model Color')
    expect(first!.className).toContain('bg-neutral-100')
    expect(text(second)).toContain('Close')
    expect(text(second)).toContain('Tamiya · Contrast, gloss')
    expect(text(second)).toContain('Owned')
    expect(text(doc.querySelector('section[aria-labelledby="matches-title"]'))).toContain('Showing the closest 2 of 32.')
    // Filters: brand, type and "only paints I own".
    expect(doc.querySelector('select[name="brand"]')?.querySelectorAll('option')).toHaveLength(3)
    expect(doc.querySelector('a[title="Show only metallics"]')).not.toBeNull()
    const own = [...doc.querySelectorAll('a')].find((a) => a.textContent?.includes('Only paints I own'))!
    expect([own.getAttribute('href'), text(own), own.getAttribute('aria-current')]).toEqual(['/paints/citadel-red?own=1', 'Only paints I own (1)', null])
    expect(doc.querySelector('h2#harmonies-title')).not.toBeNull()
    expect(doc.querySelector('nav[aria-label="Legal"]')).not.toBeNull()
  })

  it('fades a see-through paint from white, and leaves out a type the range already names', async () => {
    const wash = paint('a-wash', 'Dark Tone', { type: 'contrast', range: 'Contrast', finish: null, brandName: 'Army Painter', code: null })
    const doc = await renderServer(<Comparison {...base} symbols={{ type: 'wash', finish: null }} result={{ exact: [], close: [match(wash, 5)] }} closeTotal={1} />)
    expect(doc.querySelector('section[aria-labelledby="paint-title"]')!.getAttribute('style')).toContain('linear-gradient(to bottom, #ffffff, #9A1115 var(--fade))')
    const row = rows(doc)[0]!
    expect(text(row)).toContain('Army Painter · Contrast')
    expect(text(row)).not.toContain('Contrast, ')
    expect(row.querySelectorAll('span[style*="linear-gradient"]')).toHaveLength(2)
    expect(text(doc.querySelector('section[aria-labelledby="matches-title"]'))).not.toContain('Showing the closest')
  })

  it('offers the nearest of the type and the same colour in another type when nothing matches', async () => {
    const near = match(paint('n1', 'Far Red', { type: 'wash' }), 11.2)
    const other = match(paint('o1', 'Red Paint'), 1.5)
    const both = await renderServer(<Comparison {...base} symbols={{ type: 'wash', finish: null }} fallbacks={{ nearest: [near], otherType: [other] }} />)
    const section = text(both.querySelector('section[aria-labelledby="matches-title"]'))
    expect(section).toContain('No washes from other brands are close to this one.')
    expect(section).toContain('Nearest washes')
    expect(section).toContain('Same colour, different type')
    expect(section).toContain('Not close')

    const onlyOther = await renderServer(<Comparison {...base} symbols={{ type: 'paint', finish: null }} fallbacks={{ nearest: [], otherType: [other] }} />)
    expect(text(onlyOther.querySelector('section[aria-labelledby="matches-title"]'))).toContain('No paints from other brands are close to this one.')
    expect(text(onlyOther.querySelector('section[aria-labelledby="matches-title"]'))).not.toContain('Nearest paints')

    const onlyNear = await renderServer(<Comparison {...base} fallbacks={{ nearest: [near], otherType: [] }} />)
    expect(text(onlyNear.querySelector('section[aria-labelledby="matches-title"]'))).toContain('Nearest paints')
    expect(text(onlyNear.querySelector('section[aria-labelledby="matches-title"]'))).not.toContain('Same colour')
  })

  it('says there are no matches, or none owned, and keeps the owned filter on to turn it off', async () => {
    const none = await renderServer(<Comparison {...base} fallbacks={{ nearest: [], otherType: [] }} ownedCount={0} />)
    expect(text(none.querySelector('section[aria-labelledby="matches-title"]'))).toContain('No matches.')
    expect([...none.querySelectorAll('a')].some((a) => a.textContent?.includes('Only paints I own'))).toBe(false)

    const mine = await renderServer(<Comparison {...base} ownedOnly ownedCount={0} activeBrand="vallejo" activeKind="no-wash" harmonies={[{ id: 'complementary', name: 'Complementary', description: 'Opposite.', picks: [{ target: lchToLab({ L: 40, C: 30, h: 200 }), paint: paint('g', 'Green'), distance: 2 }] }]} />)
    expect(text(mine.querySelector('section[aria-labelledby="matches-title"]'))).toContain('None of your paints is a match.')
    const own = [...mine.querySelectorAll('a')].find((a) => a.textContent?.includes('Only paints I own'))!
    expect([own.getAttribute('href'), own.getAttribute('aria-current')]).toEqual(['/paints/citadel-red?brand=vallejo&kind=no-wash', 'true'])
    expect(text(mine.querySelector('section[aria-labelledby="harmonies-title"]'))).toContain('Complementary')
  })
})
