import { SiteHeader } from '@/components/SiteHeader'

/**
 * The shell most pages share: a full-height column, the site header, and the content.
 *
 * It exists so the page padding is set in one place rather than nine. Pages that do not fit it
 * keep their own markup and should not be bent into it: the home page fills the screen and hides
 * its overflow, the palette generator runs edge to edge with no padding, paint and colour pages
 * get their shell from `Comparison`, the admin pages get theirs from `admin/layout.tsx`, and the
 * legal pages from `LegalPage`.
 *
 * Log in, check email and welcome share a different shell (a centred panel), but only two of the
 * three can use it: check email puts the development login link between the header and the
 * content. A wrapper with an escape hatch for one caller is worse than three plain ones, so they
 * keep their own markup.
 */

/** Tailwind needs whole class names, so the widths are written out rather than built up. */
const WIDTH = {
  full: '',
  '2xl': 'max-w-2xl',
  '3xl': 'max-w-3xl',
} as const

export function Page({ width = 'full', children }: { width?: keyof typeof WIDTH; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className={`w-full flex-1 px-4 pt-8 pb-16 md:px-8 md:pt-10 ${WIDTH[width]}`.trimEnd()}>{children}</main>
    </div>
  )
}
