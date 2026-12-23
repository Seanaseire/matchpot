// Shared looks for buttons and fields on pages (the header has pill-styles.ts).

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white'

const BUTTON_SHAPE = `inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-sm ring-1 ring-black/5 disabled:cursor-not-allowed disabled:opacity-50 dark:ring-white/10 ${FOCUS}`

/** BUTTON when it is switched on, for example "In my collection". */
export const SELECTED = `${BUTTON_SHAPE} border-emerald-600 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500 dark:bg-emerald-950 dark:text-emerald-100 dark:hover:bg-emerald-900`
/** White rounded button with a border. */
export const BUTTON = `inline-flex items-center justify-center gap-2 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold shadow-sm ring-1 ring-black/5 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:ring-white/10 dark:hover:bg-neutral-800 ${FOCUS}`

/** Dark filled button, for the main action. */
export const PRIMARY = `inline-flex items-center justify-center gap-2 rounded-full bg-neutral-900 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-neutral-700 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 ${FOCUS}`

/** Text-only button, for quieter actions. */
export const QUIET = `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-50 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 ${FOCUS}`

/** Icon and text with no box, for toolbars (desktop, design C). */
export const TEXT_BUTTON = `inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-neutral-600 transition hover:text-neutral-900 disabled:cursor-not-allowed disabled:opacity-40 dark:text-neutral-400 dark:hover:text-neutral-100 ${FOCUS}`

/**
 * An action on a paint's colour panel (comparison page, design C): underlined text in the
 * panel's ink colour, set as --ink. Used in place of BUTTON.
 */
export const ON_COLOUR = `inline-flex items-center gap-1.5 rounded text-sm font-semibold text-(--ink) underline underline-offset-4 hover:no-underline disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ink)`

export const FIELD =
  'w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-base shadow-sm ring-1 ring-black/5 outline-none focus:border-neutral-500 focus:ring-4 focus:ring-neutral-200 sm:text-sm dark:border-neutral-700 dark:bg-neutral-900 dark:ring-white/10 dark:focus:ring-neutral-800'

export const LABEL = 'block text-sm font-medium'

export const ERROR =
  'rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200'
