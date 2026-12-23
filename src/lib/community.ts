// Sharing projects with the community. Pure.

import { z } from 'zod'

/** The address part for a public project: its name as a slug, plus a short random tag so two
 * projects with the same name never collide, and so links cannot be guessed from the name. */
export function projectSlug(name: string, tag: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
    .replace(/-$/, '')
  return `${base || 'project'}-${tag}`
}

/** Five characters from a-z and 2-9, leaving out look-alikes (l, o, 0, 1). */
export function slugTag(random: () => number = Math.random): string {
  const chars = 'abcdefghijkmnpqrstuvwxyz23456789'
  return Array.from({ length: 5 }, () => chars[Math.floor(random() * chars.length)]).join('')
}

export const REPORT_MAX = 500

export const reportSchema = z.object({
  slug: z.string().min(1).max(80),
  reason: z
    .string()
    .transform((s) => s.trim())
    .pipe(z.string().min(3, 'Say briefly what is wrong.').max(REPORT_MAX, `Keep it to ${REPORT_MAX} characters or fewer.`)),
})

export const visibilitySchema = z.object({
  id: z.string().min(1).max(40),
  isPublic: z.boolean(),
  showNotes: z.boolean(),
})

/** Projects on one page of /explore. */
export const EXPLORE_PAGE_SIZE = 24
