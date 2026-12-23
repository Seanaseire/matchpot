import { PAINT_ID, PROJECT_ID, PUBLIC_SLUG, type Who } from './state'

/**
 * Every page, with an address to open it at and who opens it. `page` is the file under
 * src/app, so the guard test (tests/unit/page-smoke-guard.test.ts) can fail when a page is
 * missing here. `heading` is the main heading the page must show.
 */
export interface PageRoute {
  page: string
  path: string
  who: Who
  heading: string | RegExp
}

export const ROUTES: PageRoute[] = [
  { page: 'page.tsx', path: '/', who: 'visitor', heading: 'Matchpot: find matching model paints' },
  { page: 'paints/[id]/page.tsx', path: `/paints/${PAINT_ID}`, who: 'visitor', heading: 'Mephiston Red' },
  { page: 'paints/[id]/page.tsx', path: `/paints/${PAINT_ID}`, who: 'member', heading: 'Mephiston Red' },
  { page: 'brands/[id]/page.tsx', path: '/brands/citadel', who: 'visitor', heading: 'Citadel' },
  { page: 'colour/[hex]/page.tsx', path: '/colour/9a1115', who: 'visitor', heading: '#9A1115' },
  { page: 'palette/page.tsx', path: '/palette', who: 'visitor', heading: /Palette/ },
  { page: 'palette/page.tsx', path: `/palette?project=${PROJECT_ID}`, who: 'member', heading: /Palette/ },
  { page: 'explore/page.tsx', path: '/explore', who: 'visitor', heading: 'Explore' },
  { page: 'p/[slug]/page.tsx', path: `/p/${PUBLIC_SLUG}`, who: 'visitor', heading: 'Death Korps' },
  { page: 'login/page.tsx', path: '/login', who: 'visitor', heading: /Log in/ },
  { page: 'login/check-email/page.tsx', path: '/login/check-email', who: 'visitor', heading: /Check your email/i },
  { page: 'welcome/page.tsx', path: '/welcome', who: 'new', heading: 'Nearly there' },
  { page: 'terms/page.tsx', path: '/terms', who: 'visitor', heading: 'Terms' },
  { page: 'privacy/page.tsx', path: '/privacy', who: 'visitor', heading: /Privacy/ },
  { page: 'projects/page.tsx', path: '/projects', who: 'member', heading: 'Projects' },
  { page: 'projects/[id]/page.tsx', path: `/projects/${PROJECT_ID}`, who: 'member', heading: 'Cadians' },
  { page: 'collection/page.tsx', path: '/collection', who: 'member', heading: 'My collection' },
  { page: 'settings/page.tsx', path: '/settings', who: 'member', heading: 'Settings' },
  { page: 'submit/page.tsx', path: '/submit', who: 'member', heading: 'Submit a paint' },
  { page: 'submissions/page.tsx', path: '/submissions', who: 'member', heading: /submissions/i },
  { page: 'admin/page.tsx', path: '/admin', who: 'admin', heading: 'Admin' },
  { page: 'admin/submissions/page.tsx', path: '/admin/submissions', who: 'admin', heading: 'Admin' },
  { page: 'admin/community/page.tsx', path: '/admin/community', who: 'admin', heading: 'Admin' },
  { page: 'admin/colours/page.tsx', path: '/admin/colours', who: 'admin', heading: 'Admin' },
  { page: 'admin/users/page.tsx', path: '/admin/users', who: 'admin', heading: 'Admin' },
  { page: 'not-found.tsx', path: '/paints/no-such-paint', who: 'visitor', heading: /not found|could not be found|no such/i },
]

/** Pages that need a full account: a visitor goes to log in, a new account to choose a username. */
export const ACCOUNT_ONLY = ['/projects', `/projects/${PROJECT_ID}`, '/collection', '/settings', '/submit', '/submissions']

/** Admin pages: anyone else gets "not found", so nobody learns they exist. */
export const ADMIN_ONLY = ['/admin', '/admin/submissions', '/admin/community', '/admin/colours', '/admin/users']
