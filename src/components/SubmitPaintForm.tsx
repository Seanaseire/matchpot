'use client'

import Link from 'next/link'
import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY } from '@/components/button-styles'
import { attributeLabel, FINISHES, PAINT_TYPES, toFinish, toPaintType } from '@/lib/attributes'
import { normaliseHex } from '@/lib/colour/convert'
import { BRAND_NAME_MAX, SUBMISSION_NOTE_MAX } from '@/lib/submissions'
import { submitPaint } from '@/server/actions/submissions'

/** The brand select's value for a brand that is not listed. */
const OTHER = 'other'

const EMPTY = { brandId: '', newBrand: '', name: '', code: '', range: '', hex: '#', type: '', finish: '', note: '' }

/** The form on /submit. Ranges are suggested from the chosen brand's existing ranges. */
export function SubmitPaintForm({ brands, ranges }: { brands: Array<{ id: string; name: string }>; ranges: Record<string, string[]> }) {
  const ids = { brand: useId(), newBrand: useId(), name: useId(), code: useId(), range: useId(), hex: useId(), type: useId(), finish: useId(), note: useId(), list: useId() }
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState<{ message: string; existing?: { id: string; name: string } } | null>(null)
  const [done, setDone] = useState(false)
  const [pending, startTransition] = useTransition()
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const hex = normaliseHex(form.hex)

  if (done) {
    return (
      <div className="mt-8 max-w-lg">
        <p className="font-medium">Thanks, your paint is waiting for review.</p>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">You can follow it on My submissions. Once approved it appears in search and matches.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => { setForm({ ...EMPTY, brandId: form.brandId, newBrand: form.newBrand }); setDone(false) }} className={BUTTON}>
            Submit another
          </button>
          <Link href="/submissions" className={PRIMARY}>
            My submissions
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form
      className="mt-8 grid max-w-2xl gap-5 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        startTransition(async () => {
          const other = form.brandId === OTHER
          const result = await submitPaint({ ...form, brandId: other ? '' : form.brandId, newBrand: other ? form.newBrand : '', type: toPaintType(form.type), finish: toFinish(form.finish) })
          if (result.ok) setDone(true)
          else setError({ message: result.error, existing: 'existing' in result ? result.existing : undefined })
        })
      }}
    >
      <div>
        <label htmlFor={ids.brand} className={LABEL}>Brand</label>
        <select id={ids.brand} value={form.brandId} onChange={set('brandId')} required className={`${FIELD} mt-1`}>
          <option value="">Choose a brand</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value={OTHER}>Other</option>
        </select>
        {form.brandId === OTHER && (
          <>
            <label htmlFor={ids.newBrand} className="sr-only">Brand name</label>
            <input id={ids.newBrand} value={form.newBrand} onChange={set('newBrand')} required maxLength={BRAND_NAME_MAX} autoFocus placeholder="Brand name" className={`${FIELD} mt-2`} />
          </>
        )}
      </div>
      <div>
        <label htmlFor={ids.name} className={LABEL}>Paint name</label>
        <input id={ids.name} value={form.name} onChange={set('name')} required maxLength={80} placeholder="For example, Kantor Blue" className={`${FIELD} mt-1`} />
      </div>
      <div>
        <label htmlFor={ids.code} className={LABEL}>Code <span className="font-normal text-neutral-500">(if it has one)</span></label>
        <input id={ids.code} value={form.code} onChange={set('code')} maxLength={30} placeholder="For example, 70.951" className={`${FIELD} mt-1`} />
      </div>
      <div>
        <label htmlFor={ids.range} className={LABEL}>Range <span className="font-normal text-neutral-500">(optional)</span></label>
        <input id={ids.range} value={form.range} onChange={set('range')} maxLength={60} list={ids.list} placeholder="For example, Base" className={`${FIELD} mt-1`} />
        <datalist id={ids.list}>{(ranges[form.brandId] ?? []).map((r) => <option key={r} value={r} />)}</datalist>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={ids.hex} className={LABEL}>Colour</label>
        <div className="mt-1 flex items-center gap-3">
          <input
            type="color"
            aria-label="Pick the colour"
            value={hex ?? '#888888'}
            onChange={(e) => setForm((f) => ({ ...f, hex: e.target.value.toUpperCase() }))}
            className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-neutral-300 bg-transparent p-0.5 dark:border-neutral-700"
          />
          <input id={ids.hex} value={form.hex} onChange={set('hex')} required maxLength={7} placeholder="#960C09" spellCheck={false} className={`${FIELD} max-w-40 font-mono`} aria-describedby={`${ids.hex}-help`} />
          <span aria-hidden="true" className="h-10 flex-1 rounded-lg border border-neutral-200 dark:border-neutral-800" style={{ backgroundColor: hex ?? 'transparent' }} />
        </div>
        <p id={`${ids.hex}-help`} className="mt-1 text-xs text-neutral-500">The brand&rsquo;s published swatch is best. A photo of a painted swatch in daylight is next best.</p>
      </div>
      <div>
        <label htmlFor={ids.type} className={LABEL}>Type</label>
        <select id={ids.type} value={form.type} onChange={set('type')} className={`${FIELD} mt-1`}>
          <option value="">Not sure</option>
          {PAINT_TYPES.map((t) => <option key={t} value={t}>{attributeLabel(t)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor={ids.finish} className={LABEL}>Finish</label>
        <select id={ids.finish} value={form.finish} onChange={set('finish')} className={`${FIELD} mt-1`}>
          <option value="">Not sure</option>
          {FINISHES.map((t) => <option key={t} value={t}>{attributeLabel(t)}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={ids.note} className={LABEL}>Where is the colour from? <span className="font-normal text-neutral-500">(optional, for the reviewer)</span></label>
        <textarea id={ids.note} value={form.note} onChange={set('note')} rows={3} maxLength={SUBMISSION_NOTE_MAX} placeholder="For example, the brand's website, or my own swatch photo" className={`${FIELD} mt-1 resize-none`} />
      </div>
      {error && (
        <p role="alert" className={`${ERROR} sm:col-span-2`}>
          {error.message}{' '}
          {error.existing && <Link href={`/paints/${error.existing.id}`} className="font-semibold underline">See {error.existing.name}</Link>}
        </p>
      )}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} aria-busy={pending} className={PRIMARY}>
          {pending ? 'Submitting…' : 'Submit for review'}
        </button>
      </div>
    </form>
  )
}
