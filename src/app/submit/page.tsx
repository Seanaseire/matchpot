import type { Metadata } from 'next'
import Link from 'next/link'

import { Page } from '@/components/Page'
import { SubmitPaintForm } from '@/components/SubmitPaintForm'
import { requireAccount } from '@/lib/auth-helpers'
import { getCatalogue } from '@/server/queries/paints'

export const metadata: Metadata = { title: 'Submit a paint' }

/** Suggest a paint that is missing from the catalogue. An admin reviews it. */
export default async function SubmitPage() {
  await requireAccount()
  const { brands, paints } = await getCatalogue()
  const sets = new Map<string, Set<string>>()
  for (const p of paints) if (p.range) sets.set(p.brand, (sets.get(p.brand) ?? new Set()).add(p.range))
  const ranges = Object.fromEntries([...sets].map(([brand, set]) => [brand, [...set].sort()]))

  return (
    <Page>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Submit a paint</h1>
      <p className="mt-1 max-w-prose text-sm text-neutral-600 dark:text-neutral-400">
        Missing a paint? Tell us about it. A moderator checks each one before it is added. Matches are worked out by the
        colour, so the colour is the important part. <Link href="/submissions" className="font-semibold underline underline-offset-4">My submissions</Link>
      </p>
      <SubmitPaintForm brands={brands.map(({ id, name }) => ({ id, name }))} ranges={ranges} />
    </Page>
  )
}
