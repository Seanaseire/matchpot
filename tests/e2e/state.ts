// What the end-to-end seed creates and the tests rely on. Shared by seed.ts and the specs.

export const E2E_PORT = 3100
export const BASE_URL = `http://localhost:${E2E_PORT}`

/** Session cookies, one per kind of visitor. A visitor has none. */
export const SESSIONS = {
  member: 'e2e-session-member',
  new: 'e2e-session-new',
  admin: 'e2e-session-admin',
} as const

export type Who = 'visitor' | keyof typeof SESSIONS

export const MEMBER = { id: 'e2e-user-member', username: 'e2e_member', email: 'member@e2e.test' }
export const NEW_ACCOUNT = { id: 'e2e-user-new', email: 'new@e2e.test' }
export const ADMIN = { id: 'e2e-user-admin', username: 'e2e_admin', email: 'admin@e2e.test' }

export const PROJECT_ID = 'e2eproject0001'
export const PUBLIC_SLUG = 'e2e-public-abcde'
export const PAINT_ID = 'citadel-mephiston-red'
