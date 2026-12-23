import path from 'node:path'

import { expect, test, type Page } from '@playwright/test'

import { ACCOUNT_ONLY, ADMIN_ONLY, ROUTES } from './routes'
import { BASE_URL, MEMBER, SESSIONS, type Who } from './state'

// Every page, opened as the visitor it is for: it answers, shows its heading, throws nothing in
// the browser, loads every file it asks for, and passes an axe accessibility check. Then the
// redirects and the admin pages' "not found" for everyone else.

const axePath = path.resolve('node_modules/axe-core/axe.min.js')

async function as(page: Page, who: Who) {
  if (who === 'visitor') return
  await page.context().addCookies([{ name: 'authjs.session-token', value: SESSIONS[who], url: BASE_URL }])
}

/** Collects what went wrong while a page loaded: errors thrown, and failed requests to the app. */
function watch(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`))
  page.on('response', (r) => {
    // A request the app answered with an error. The page itself is checked separately; a
    // not-found page answers 404 on purpose.
    if (r.url().startsWith(BASE_URL) && r.status() >= 400 && r.request().resourceType() !== 'document') problems.push(`${r.status()} ${r.url()}`)
  })
  page.on('requestfailed', (r) => {
    // Next cancels prefetches and streams when a page is left; those are not failures.
    if (r.url().startsWith(BASE_URL) && r.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`failed ${r.url()} ${r.failure()?.errorText}`)
  })
  return problems
}

async function accessibilityProblems(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: axePath })
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: Document, opts: object) => Promise<{ violations: Array<{ id: string; help: string; nodes: Array<{ target: string[] }> }> }> } }).axe
    // The home page's paint grid is decorative: hidden from screen readers, names only just
    // readable by design (PaintGrid). WCAG exempts decorative text from contrast.
    const result = await axe.run({ exclude: [['[data-decorative]']] } as unknown as Document, { resultTypes: ['violations'] })
    return result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')})`)
  })
}

for (const route of ROUTES) {
  test(`${route.path} as ${route.who}`, async ({ page }) => {
    await as(page, route.who)
    const problems = watch(page)
    const response = await page.goto(route.path)
    const notFoundPage = route.page === 'not-found.tsx'
    expect(response!.status(), 'status').toBe(notFoundPage ? 404 : 200)
    expect(new URL(page.url()).pathname, 'no redirect').toBe(route.path.split('?')[0])
    await expect(page.getByRole('heading', { level: 1, name: route.heading }).first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(problems, 'errors and failed requests').toEqual([])
    expect(await accessibilityProblems(page), 'accessibility').toEqual([])
  })
}

test.describe('redirects', () => {
  for (const path of ACCOUNT_ONLY) {
    test(`${path} sends a visitor to log in and a new account to choose a username`, async ({ page }) => {
      await page.goto(path)
      expect(new URL(page.url()).pathname).toBe('/login')
      await as(page, 'new')
      await page.goto(path)
      expect(new URL(page.url()).pathname).toBe('/welcome')
    })
  }

  test('/login and /welcome send someone signed in on', async ({ page }) => {
    await as(page, 'new')
    await page.goto('/login')
    expect(new URL(page.url()).pathname).toBe('/welcome')
    await page.context().clearCookies()
    await as(page, 'member')
    await page.goto('/login')
    expect(new URL(page.url()).pathname).toBe('/')
    await page.goto('/welcome')
    expect(new URL(page.url()).pathname).toBe('/')
  })

  test('/welcome sends a visitor to log in', async ({ page }) => {
    await page.goto('/welcome')
    expect(new URL(page.url()).pathname).toBe('/login')
  })
})

test.describe('admin pages', () => {
  for (const path of ADMIN_ONLY) {
    test(`${path} is "not found" for a visitor and a member`, async ({ page }) => {
      for (const who of ['visitor', 'member'] as const) {
        await page.context().clearCookies()
        await as(page, who)
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1, name: ROUTES.find((r) => r.page === 'not-found.tsx')!.heading })).toBeVisible()
        await expect(page.getByRole('heading', { level: 1, name: 'Admin' })).toHaveCount(0)
      }
    })
  }
})

test('a signed-in member sees their name in the account menu', async ({ page }) => {
  await as(page, 'member')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: `Account: ${MEMBER.username}` })).toBeVisible()
})
