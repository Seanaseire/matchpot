'use client'

import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY, TEXT_BUTTON } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { attributeLabel, FINISHES, PAINT_TYPES, toFinish, toPaintType } from '@/lib/attributes'
import { normaliseHex } from '@/lib/colour/convert'
import { approveSubmission, rejectSubmission } from '@/server/actions/admin'
import { BRAND_NAME_MAX } from '@/lib/submissions'
import type { SubmissionRow } from '@/server/queries/submissions'

/** The brand select's value for a brand that is not listed yet. */
const NEW = 'new'

interface Props {
  row: SubmissionRow
  brands: Array<{ id: string; name: string }>
  /** The nearest existing paints of the same brand, to spot duplicates. */
  nearest: Array<{ id: string; name: string; hex: string; distance: number }>
}

/** Review one pending submission: correct its details, then approve or reject. */
export function ReviewSubmission({ row, brands, nearest }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={PRIMARY}>
        Review
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Review ${row.name}`}>
        {open && <ReviewForm {...{ row, brands, nearest }} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  )
}

function ReviewForm({ row, brands, nearest, onDone }: Props & { onDone: () => void }) {
  const id = useId()
  const [v, setV] = useState({ brandId: row.brandId ?? NEW, newBrand: row.newBrand ?? '', name: row.name, code: row.code ?? '', range: row.range ?? '', hex: row.hex, type: row.type ?? '', finish: row.finish ?? '', note: row.note ?? '' })
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((x) => ({ ...x, [k]: e.target.value }))
  const hex = normaliseHex(v.hex)

  function approve() {
    setError(null)
    startTransition(async () => {
      const isNew = v.brandId === NEW
      const r = await approveSubmission({ id: row.id, values: { ...v, brandId: isNew ? '' : v.brandId, newBrand: isNew ? v.newBrand : '', type: toPaintType(v.type), finish: toFinish(v.finish) } })
      if (r.ok) onDone()
      else setError(r.error)
    })
  }
  function reject() {
    setError(null)
    startTransition(async () => {
      const r = await rejectSubmission({ id: row.id, reviewNote: reason })
      if (r.ok) onDone()
      else setError(r.error)
    })
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-neutral-500">From {row.submitter}{row.note ? `: “${row.note}”` : ''}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor={`${id}b`} className={LABEL}>Brand</label>
          <select id={`${id}b`} value={v.brandId} onChange={set('brandId')} className={`${FIELD} mt-1`}>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value={NEW}>New brand</option>
          </select>
          {v.brandId === NEW && (
            <>
              <label htmlFor={`${id}nb`} className="sr-only">New brand name</label>
              <input id={`${id}nb`} value={v.newBrand} onChange={set('newBrand')} maxLength={BRAND_NAME_MAX} placeholder="Brand name" className={`${FIELD} mt-2`} />
              <p className="mt-1 text-xs text-neutral-500">Approving adds this brand to the catalogue. Pick a listed brand instead if it is one of them.</p>
            </>
          )}
        </div>
        <div className="col-span-2">
          <label htmlFor={`${id}n`} className={LABEL}>Name</label>
          <input id={`${id}n`} value={v.name} onChange={set('name')} maxLength={80} className={`${FIELD} mt-1`} />
        </div>
        <div>
          <label htmlFor={`${id}c`} className={LABEL}>Code</label>
          <input id={`${id}c`} value={v.code} onChange={set('code')} maxLength={30} className={`${FIELD} mt-1`} />
        </div>
        <div>
          <label htmlFor={`${id}r`} className={LABEL}>Range</label>
          <input id={`${id}r`} value={v.range} onChange={set('range')} maxLength={60} className={`${FIELD} mt-1`} />
        </div>
        <div className="col-span-2">
          <label htmlFor={`${id}h`} className={LABEL}>Colour</label>
          <div className="mt-1 flex items-center gap-2">
            <input id={`${id}h`} value={v.hex} onChange={set('hex')} maxLength={7} spellCheck={false} className={`${FIELD} max-w-32 font-mono`} />
            <span aria-hidden="true" className="h-10 flex-1 rounded-lg border border-neutral-200 dark:border-neutral-800" style={{ backgroundColor: hex ?? 'transparent' }} />
          </div>
        </div>
        <div>
          <label htmlFor={`${id}t`} className={LABEL}>Type</label>
          <select id={`${id}t`} value={v.type} onChange={set('type')} className={`${FIELD} mt-1`}>
            <option value="">Work it out</option>
            {PAINT_TYPES.map((t) => <option key={t} value={t}>{attributeLabel(t)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}f`} className={LABEL}>Finish</label>
          <select id={`${id}f`} value={v.finish} onChange={set('finish')} className={`${FIELD} mt-1`}>
            <option value="">Work it out</option>
            {FINISHES.map((t) => <option key={t} value={t}>{attributeLabel(t)}</option>)}
          </select>
        </div>
      </div>

      {nearest.length > 0 && (
        <div>
          <p className={LABEL}>Nearest paints already in this brand</p>
          <ul className="mt-1.5 space-y-1 text-sm">
            {nearest.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span aria-hidden="true" className="size-5 shrink-0 rounded border border-neutral-200 dark:border-neutral-700" style={{ backgroundColor: p.hex }} />
                <a href={`/paints/${p.id}`} target="_blank" rel="noreferrer" className="truncate underline-offset-2 hover:underline">{p.name}</a>
                <span className="ml-auto shrink-0 text-xs text-neutral-500">{p.distance.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rejecting && (
        <div>
          <label htmlFor={`${id}x`} className={LABEL}>Why not? <span className="font-normal text-neutral-500">(shown to the submitter)</span></label>
          <input id={`${id}x`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} autoFocus placeholder="For example: already listed as Kantor Blue" className={`${FIELD} mt-1`} />
        </div>
      )}
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {rejecting ? (
          <>
            <button type="button" onClick={() => setRejecting(false)} className={BUTTON}>Back</button>
            <button type="button" onClick={reject} disabled={pending} className="inline-flex items-center rounded-full bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">
              {pending ? 'Rejecting…' : 'Reject'}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setRejecting(true)} className={`${TEXT_BUTTON} mr-auto text-red-700 dark:text-red-400`}>Reject…</button>
            <button type="button" onClick={onDone} className={BUTTON}>Cancel</button>
            <button type="button" onClick={approve} disabled={pending || !hex} aria-busy={pending} className={PRIMARY}>
              {pending ? 'Adding…' : 'Approve and add'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
