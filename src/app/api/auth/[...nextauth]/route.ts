import { handlers } from '@/lib/auth'

// Auth.js owns this route: sign-in links, the Google callback, sign-out and the session.
export const { GET, POST } = handlers
