import { Kaushan_Script } from 'next/font/google'

/**
 * The wordmark font: Kaushan Script, a brush script (chosen in the design review; see the
 * vault's Matchpot Design page). Only the logo uses it. next/font hosts it with the site, so
 * there is no request to Google when a page loads.
 */
export const wordmarkFont = Kaushan_Script({ weight: '400', subsets: ['latin'], display: 'swap' })
