// Dates as the site writes them. Pure: no framework or database imports.
//
// Always UTC, never the reader's time zone. Every date shown is a record of when something
// happened (an account was created, a report was made), and those should read the same to
// everyone looking at them, including two admins in different places discussing the same row.

/** "3 Feb 2026". For lists and tables. */
const SHORT = new Intl.DateTimeFormat('en-IE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "3 February 2026". For prose, where the abbreviation reads badly. */
const LONG = new Intl.DateTimeFormat('en-IE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export const formatDate = (date: Date): string => SHORT.format(date)
export const formatLongDate = (date: Date): string => LONG.format(date)
