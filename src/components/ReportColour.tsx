'use client'

import Link from 'next/link'
import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { normaliseHex } from '@/lib/colour/convert'
import { PAINT_ISSUE_LABELS, PAINT_ISSUES, PAINT_REPORT_NOTE_MAX, type PaintIssue } from '@/lib/paint-report'
import { reportPaint } from '@/server/actions/paint-report'

type Viewer = 'guest' | 'incomplete' | 'account'

// Sits in the panel's action row, boxed like the other actions (ON_COLOUR): the same 16px icon
// and the same line height, so it lines up with their icons whether the row wraps or stacks.
const ON_COLOUR_ICON =
  'inline-flex h-5 items-center rounded text-(--ink) transition hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ink)'

const Flag = () => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 21V4" />
    <path d="M5 4h12l-2 4 2 4H5" />
  </svg>
)

/** The flag on a paint page: tell the moderators the colour looks wrong. Needs an account. */
export function ReportColour({ paintId, paintName, hex, viewer }: { paintId: string; paintName: string; hex: string; viewer: Viewer }) {
  const [open, setOpen] = useState(false)
  if (viewer !== 'account') {
    return (
      <Link href={viewer === 'incomplete' ? '/welcome' : '/login'} aria-label="Log in to report a problem with this colour" title="Log in to report a problem with this colour" className={ON_COLOUR_ICON}>
        <Flag />
      </Link>
    )
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="Report a problem with this colour" title="Report a problem with this colour" className={ON_COLOUR_ICON}>
        <Flag />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Report the colour of ${paintName}`}>
        {open && <ReportForm paintId={paintId} hex={hex} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  )
}

function ReportForm({ paintId, hex, onDone }: { paintId: string; hex: string; onDone: () => void }) {
  const ids = { issue: useId(), hex: useId(), note: useId() }
  const [issue, setIssue] = useState<PaintIssue | null>(null)
  const [suggested, setSuggested] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()
  const suggestedHex = normaliseHex(suggested)

  if (sent) {
    return (
      <div>
        <p className="text-sm text-neutral-700 dark:text-neutral-300">Thanks. A moderator will check the colour.</p>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onDone} className={BUTTON}>
            Close
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!issue) return
        setError(null)
        startTransition(async () => {
          const r = await reportPaint({ paintId, issue, suggestedHex: suggested, note })
          if (r.ok) setSent(true)
          else setError(r.error)
        })
      }}
      className="space-y-5"
    >
      <fieldset>
        <legend className={LABEL}>What looks wrong?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {PAINT_ISSUES.map((i) => (
            <label
              key={i}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${
                issue === i ? 'border-neutral-900 font-semibold dark:border-white' : 'border-neutral-300 dark:border-neutral-700'
              }`}
            >
              <input type="radio" name={ids.issue} value={i} checked={issue === i} onChange={() => setIssue(i)} className="accent-neutral-900 dark:accent-white" />
              {PAINT_ISSUE_LABELS[i]}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor={ids.hex} className={LABEL}>
          What should it look like? <span className="font-normal text-neutral-500">(optional)</span>
        </label>
        <div className="mt-1 flex items-center gap-3">
          <input
            type="color"
            aria-label="Pick the colour it should be"
            value={suggestedHex ?? hex}
            onChange={(e) => setSuggested(e.target.value.toUpperCase())}
            className="h-10 w-14 shrink-0 cursor-pointer rounded-lg border border-neutral-300 bg-transparent p-0.5 dark:border-neutral-700"
          />
          <input id={ids.hex} value={suggested} onChange={(e) => setSuggested(e.target.value)} maxLength={7} placeholder={hex} spellCheck={false} className={`${FIELD} max-w-32 font-mono`} />
          {/* Now and suggested, side by side. */}
          <span aria-hidden="true" className="flex h-10 flex-1 overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-800">
            <span className="flex-1" style={{ backgroundColor: hex }} />
            {suggestedHex && <span className="flex-1" style={{ backgroundColor: suggestedHex }} />}
          </span>
        </div>
      </div>

      <div>
        <label htmlFor={ids.note} className={LABEL}>
          Anything else? <span className="font-normal text-neutral-500">{issue === 'other' ? '(needed)' : '(optional)'}</span>
        </label>
        <textarea
          id={ids.note}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={PAINT_REPORT_NOTE_MAX}
          rows={3}
          placeholder="For example: my pot is much warmer than this"
          className={`${FIELD} mt-1 resize-none`}
        />
      </div>

      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={BUTTON}>
          Cancel
        </button>
        <button type="submit" disabled={pending || !issue || (issue === 'other' && note.trim().length < 3)} aria-busy={pending} className={PRIMARY}>
          {pending ? 'Sending\u2026' : 'Send report'}
        </button>
      </div>
    </form>
  )
}
