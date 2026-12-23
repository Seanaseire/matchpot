import { JSDOM } from 'jsdom'
import type { ReactElement } from 'react'
import { prerender } from 'react-dom/static'

/**
 * Renders a tree with async Server Components in it, as the server does, and returns it as a
 * document to query. Testing Library's render cannot wait for an async component; prerender
 * waits for all of them. The result is the HTML before hydration: no effects or handlers run.
 */
export async function renderServer(element: ReactElement): Promise<Document> {
  const { prelude } = await prerender(element)
  const html = await new Response(prelude).text()
  return new JSDOM(`<!doctype html><body>${html}</body>`).window.document
}
