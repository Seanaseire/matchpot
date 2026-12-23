import { PrismaAdapter } from '@auth/prisma-adapter'
import NextAuth, { type NextAuthConfig } from 'next-auth'
import Google from 'next-auth/providers/google'
import Resend from 'next-auth/providers/resend'

import { db } from '@/lib/db'
import { escapeLike } from '@/lib/escape-like'
import { parseEmailFrom } from '@/lib/email-from'
import { currentClientAddress, RATE_LIMITS, takeRateLimits } from '@/server/rate-limit'

/**
 * Auth.js configuration. Passwordless only: an email link, and Google when
 * it is configured. There are no passwords to store, reset or leak.
 *
 * Only submitting paints and saving palettes need an account. Searching never does.
 */

const resendApiKey = process.env.AUTH_RESEND_KEY

/**
 * The sender address. When real email is sent (a Resend key is set), a missing or malformed
 * EMAIL_FROM stops the app at start-up with a clear message, rather than every sign-in failing
 * later with an error that only shows in the Resend logs. Without a key the link is printed to
 * the terminal, so any value will do.
 */
const emailFromResult = parseEmailFrom(process.env.EMAIL_FROM)
if (resendApiKey && !emailFromResult.ok) {
  throw new Error(`Sign-in email is not configured: ${emailFromResult.error}`)
}
// this fallback is only used when no Resend key is set, and then nothing is sent, so no behaviour can tell it from any other text.
const emailFrom = emailFromResult.ok ? emailFromResult.value : 'Matchpot <noreply@localhost>'

/**
 * Email sign-in. With a Resend API key, the provider sends real email. Without one (the
 * normal state in development) the link is printed to the terminal instead, so the whole flow
 * works with nothing set up. The provider id stays `resend` either way.
 */
const emailProvider = Resend({
  // the placeholder is never sent anywhere (no key means sendVerificationRequest below prints the link), so any text behaves the same.
  apiKey: resendApiKey || 'unused-in-development',
  from: emailFrom,
  ...(resendApiKey
    ? {}
    : {
        sendVerificationRequest({ identifier, url }) {
          // Deliberately console output: this is the development delivery mechanism.
          console.log(
            [
              '',
              '  Matchpot sign-in link',
              `  to:  ${identifier}`,
              `  ${url}`,
              '',
              '  No AUTH_RESEND_KEY is set, so the link is printed instead of emailed.',
              '  Open it in the browser to sign in.',
              '',
            ].join('\n'),
          )
        },
      }),
})

/**
 * Google is only offered when both credentials are set. A button that fails with an opaque
 * OAuth error is worse than no button.
 */
const googleId = process.env.AUTH_GOOGLE_ID
const googleSecret = process.env.AUTH_GOOGLE_SECRET
const googleProvider = googleId && googleSecret ? [Google({ clientId: googleId, clientSecret: googleSecret })] : []

export const providerIds = {
  email: 'resend' as const,
  google: 'google' as const,
}

export const isGoogleEnabled = googleProvider.length > 0

/**
 * Whether email links can reach people. In development the link is printed to the terminal, so
 * it always works. In production it needs a Resend key, or links would only reach the logs.
 */
export const isEmailEnabled = Boolean(resendApiKey) || process.env.NODE_ENV !== 'production'

/** Whether anyone can log in at all. The log-in page says so when not. */
export const isLoginAvailable = isEmailEnabled || isGoogleEnabled

export const authConfig: NextAuthConfig = {
  adapter: PrismaAdapter(db),

  // Database sessions rather than JWT: they can be revoked on the server. A request with no
  // session cookie makes no database call.
  session: { strategy: 'database' },

  providers: [emailProvider, ...googleProvider],

  pages: {
    signIn: '/login',
    verifyRequest: '/login/check-email',
    // Errors (an expired or used link, a failed Google sign-in) come back to the log-in page,
    // which explains them, rather than Auth.js's own unstyled page.
    error: '/login',
  },

  callbacks: {
    /**
     * Refuses a disabled account, both when a log-in link is requested (so no email is sent)
     * and when a link or Google sign-in is completed. Looked up by email, which is unique,
     * because for a first-time sign-in there is no User row id yet.
     *
     * The address is escaped: Prisma compiles `equals` with `mode: 'insensitive'` to ILIKE, so
     * an unescaped `%` or `_` would match a different user's row (src/lib/escape-like.ts).
     */
    async signIn({ user, email }) {
      if (email?.verificationRequest && user.email) {
        const addressRule = RATE_LIMITS.emailAddress
        const ipRule = RATE_LIMITS.emailIp
        const limited = await takeRateLimits([
          { scope: 'login-email:address', identity: user.email.toLowerCase(), ...addressRule },
          { scope: 'login-email:ip', identity: await currentClientAddress(), ...ipRule },
        ])
        if (!limited.allowed) return false
      }
      if (!user.email) return true
      const found = await db.user.findFirst({ where: { email: { equals: escapeLike(user.email), mode: 'insensitive' } }, select: { disabledAt: true } })
      return !found?.disabledAt
    },

    /**
     * Expose `id`, `username` and `role` on the session. `username` is null until /welcome is
     * done, and callers must handle that (src/lib/auth-helpers.ts). `role` is read from the
     * User row on every request, so a change in the database applies at once.
     */
    session({ session, user }) {
      // Built field by field. session here is the whole Session row and user the whole User
      // row, and returning them would put the session token (the HttpOnly cookie's value) and
      // every User column into the public /api/auth/session response.
      return {
        expires: session.expires,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          image: user.image,
          username: user.username ?? null,
          role: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
        },
      }
    },
  },
}

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig)
