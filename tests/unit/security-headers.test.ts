import { describe, expect, it } from 'vitest'

import nextConfig from '../../next.config'

describe('security response headers', () => {
  it('blocks framing, MIME sniffing and unnecessary browser capabilities', async () => {
    const groups = await nextConfig.headers!()
    const headers = new Map(groups[0]!.headers.map((header) => [header.key, header.value]))
    expect(headers.get('X-Frame-Options')).toBe('DENY')
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    expect(headers.get('Permissions-Policy')).toContain('camera=()')
  })

  it('sets structural CSP protections on every route', async () => {
    const groups = await nextConfig.headers!()
    expect(groups[0]!.source).toBe('/(.*)')
    const csp = groups[0]!.headers.find((header) => header.key === 'Content-Security-Policy')?.value
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("form-action 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
  })
})
