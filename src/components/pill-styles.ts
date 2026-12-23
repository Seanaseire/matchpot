// Shared look for the round buttons in the header: Log in and the theme toggle.

export const PILL_STYLES = {
  // Home page: white pill with a soft shadow, over the paint grid.
  floating:
    'border-white bg-white text-neutral-900 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)] hover:bg-neutral-100 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800',
  // Page header: matches the search bar beside it.
  plain:
    'border-neutral-300 bg-white text-neutral-900 shadow-sm hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800',
} as const

export type PillVariant = keyof typeof PILL_STYLES

export const PILL_BASE =
  'shrink-0 rounded-full border text-sm font-semibold ring-1 ring-black/5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:ring-white/10 dark:focus-visible:outline-white'
