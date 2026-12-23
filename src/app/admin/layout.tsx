import type { Metadata } from 'next'

import { AdminNav } from '@/components/AdminNav'
import { SiteHeader } from '@/components/SiteHeader'
import { requireAdmin } from '@/lib/auth-helpers'
import { adminNavCounts } from '@/server/queries/admin'

export const metadata: Metadata = { title: { default: 'Admin', template: '%s · Admin · Matchpot' }, robots: { index: false } }

/** The admin area. Anyone without the ADMIN role gets the normal "not found" page. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin()
  const counts = await adminNavCounts()
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="w-full flex-1 px-4 pt-8 pb-16 md:px-8 md:pt-10">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Admin</h1>
        <AdminNav counts={counts} />
        <div className="mt-8">{children}</div>
      </main>
    </div>
  )
}
