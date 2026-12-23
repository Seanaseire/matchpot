/**
 * Session and user type additions.
 *
 * `username` is nullable on purpose: the Auth.js adapter creates the User row at the first
 * sign-in, before the person has chosen one. So someone can be signed in without an account in
 * the sense that matters. Keeping it nullable makes every caller handle that state.
 */
import type { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      username: string | null
      role?: 'USER' | 'ADMIN'
    } & DefaultSession['user']
  }

  interface User {
    username?: string | null
    role?: 'USER' | 'ADMIN'
  }
}
