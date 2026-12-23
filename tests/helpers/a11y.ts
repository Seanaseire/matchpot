import axe from 'axe-core'
import { expect } from 'vitest'

/**
 * Fails with the list of accessibility problems axe-core finds in `container`. Colour contrast
 * is left out (jsdom does no layout, so it cannot measure it); "region" too, since components
 * are checked on their own, outside a page's landmarks.
 */
export async function expectAccessible(container: Element = document.body): Promise<void> {
  const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
  expect(result.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)).toEqual([])
}
