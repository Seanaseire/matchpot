import { z } from 'zod'

/**
 * Username rules, in one place, used by both the form and the server action. A username is
 * username is public and may appear in URLs, so the rules are tight.
 */

/** Names that would collide with routes or imply an authority the holder does not have. */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  // Routes
  'api',
  'auth',
  'login',
  'logout',
  'signin',
  'signout',
  'signup',
  'welcome',
  'settings',
  'paints',
  'paint',
  'colour',
  'color',
  'palette',
  'palettes',
  'projects',
  'project',
  'collection',
  'explore',
  'p',
  'submit',
  'submissions',
  'search',
  'new',
  'edit',
  'u',
  'data',
  'static',
  '_next',
  'favicon',
  'icon',
  // Implied authority
  'admin',
  'administrator',
  'moderator',
  'mod',
  'staff',
  'official',
  'matchpot',
  'support',
  'help',
  'root',
  'system',
  // Pages likely to be wanted later
  'about',
  'contact',
  'terms',
  'privacy',
  'me',
])

export const USERNAME_MIN = 3
export const USERNAME_MAX = 30

/** Starts with a letter, then letters, digits or underscores. */
const USERNAME_PATTERN = /^[a-z][a-z0-9_]*$/

/** Lowercase, so `Sean` and `sean` cannot both exist and the unique index does the work. */
export function normaliseUsername(input: string): string {
  return input.trim().toLowerCase()
}

export const usernameSchema = z
  .string()
  .transform(normaliseUsername)
  .pipe(
    z
      .string()
      .min(USERNAME_MIN, `Must be at least ${USERNAME_MIN} characters.`)
      .max(USERNAME_MAX, `Must be at most ${USERNAME_MAX} characters.`)
      .regex(USERNAME_PATTERN, 'Use lowercase letters, numbers and underscores, starting with a letter.')
      .refine((value) => !RESERVED_USERNAMES.has(value), { message: 'That name is reserved. Please choose another.' }),
  )

export const setUsernameSchema = z.object({ username: usernameSchema })
