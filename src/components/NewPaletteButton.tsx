'use client'

import Link from 'next/link'
import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY, QUIET } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { PaintSearch, type FoundPaint } from '@/components/PaintSearchDialog'
import { SwatchStrip } from '@/components/SwatchStrip'
import { NAME_MAX, SAVED_MAX, SAVED_MIN } from '@/lib/validations/palette'
import { savePalette } from '@/server/actions/palettes'

/**
 * "New palette" on a project's page: name it and pick its paints by search (2 to 10), or go to
 * the generator with this project chosen for Save.
 */
export function NewPaletteButton({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={PRIMARY}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
        New palette
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`New palette in ${projectName}`}>
        {open && <NewPaletteForm projectId={projectId} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  )
}

function NewPaletteForm({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const nameId = useId()
  const [name, setName] = useState('New palette')
  const [picked, setPicked] = useState<FoundPaint[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const full = picked.length >= SAVED_MAX
  const short = SAVED_MIN - picked.length

  function submit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const result = await savePalette({ name, paintIds: picked.map((p) => p.id), harmony: null, to: { projectId } })
      if (result.ok) onDone()
      else setError(result.error)
    })
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label htmlFor={nameId} className={LABEL}>
          Palette name
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX}
          required
          className={`${FIELD} mt-1`}
        />
      </div>

      <div>
        <p className={LABEL}>
          Colours <span className="font-normal text-neutral-500">({picked.length} of {SAVED_MAX})</span>
        </p>
        {picked.length === 0 ? (
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Search below and pick at least {SAVED_MIN} paints.</p>
        ) : (
          <>
            <SwatchStrip hexes={picked.map((p) => p.hex)} className="mt-1.5 h-8" />
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {picked.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setPicked((cur) => cur.filter((x) => x.id !== p.id))}
                    aria-label={`Remove ${p.name}`}
                    title="Remove"
                    className="inline-flex max-w-48 items-center gap-1.5 rounded-full border border-neutral-300 py-0.5 pr-2 pl-1 text-xs hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
                  >
                    <span aria-hidden="true" className="size-4 shrink-0 rounded-full ring-1 ring-black/10" style={{ backgroundColor: p.hex }} />
                    <span className="truncate">{p.name}</span>
                    <span aria-hidden="true" className="text-neutral-500">
                      ×
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {full ? (
        <p className="text-sm text-neutral-600 dark:text-neutral-400">A palette holds at most {SAVED_MAX} colours.</p>
      ) : (
        <PaintSearch
          // Picked paints show as disabled, and the search goes once the palette is full.
          onPick={(p) => setPicked((cur) => [...cur, p])}
          exclude={picked.map((p) => p.id)}
          pickedLabel="Picked"
          autoFocus
          listClassName="h-[min(30vh,14rem)]"
        />
      )}

      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
        <Link href={`/palette?project=${projectId}`} className={`${QUIET} mr-auto`}>
          Use the generator instead
        </Link>
        <button type="button" onClick={onDone} className={BUTTON}>
          Cancel
        </button>
        <button type="submit" disabled={pending || short > 0} aria-busy={pending} className={PRIMARY}>
          {pending ? 'Creating…' : short > 0 ? `Pick ${short} more` : 'Create'}
        </button>
      </div>
    </form>
  )
}
