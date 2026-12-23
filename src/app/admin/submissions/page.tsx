import Link from 'next/link'

import { ReviewSubmission } from '@/components/ReviewSubmission'
import { SubmissionList } from '@/components/SubmissionList'
import { deltaE2000 } from '@/lib/colour/ciede2000'
import { hexToLab } from '@/lib/colour/convert'
import { getCatalogue } from '@/server/queries/paints'
import { listSubmissions } from '@/server/queries/submissions'

export const metadata = { title: 'Submissions' }

const TABS = [
  ['PENDING', 'Waiting'],
  ['APPROVED', 'Approved'],
  ['REJECTED', 'Rejected'],
] as const

export default async function AdminSubmissions({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: raw } = await searchParams
  const status = TABS.some(([s]) => s === raw) ? (raw as (typeof TABS)[number][0]) : 'PENDING'
  const [rows, catalogue] = await Promise.all([listSubmissions(status), getCatalogue()])
  const brands = catalogue.brands.map(({ id, name }) => ({ id, name }))

  return (
    <div>
      <div className="flex gap-4 text-sm">
        {TABS.map(([s, label]) => (
          <Link key={s} href={s === 'PENDING' ? '/admin/submissions' : `/admin/submissions?status=${s}`} aria-current={s === status ? 'page' : undefined} className={s === status ? 'font-semibold underline underline-offset-4' : 'text-neutral-600 hover:underline dark:text-neutral-400'}>
            {label}
          </Link>
        ))}
      </div>
      <div className="mt-5">
        {rows.length === 0 ? (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">{status === 'PENDING' ? 'Nothing waiting for review.' : 'None yet.'}</p>
        ) : (
          <SubmissionList
            rows={rows}
            actions={(r) => {
              if (r.status !== 'PENDING') return null
              const lab = hexToLab(r.hex)
              const nearest = catalogue.paints
                .filter((p) => p.brand === r.brandId)
                .map((p) => ({ id: p.id, name: p.name, hex: p.hex, distance: deltaE2000(lab, p.lab) }))
                .sort((a, b) => a.distance - b.distance)
                .slice(0, 3)
              return <ReviewSubmission row={r} brands={brands} nearest={nearest} />
            }}
          />
        )}
      </div>
    </div>
  )
}
