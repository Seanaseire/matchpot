'use client'

import { useEffect, useId, useState } from 'react'

import { FIELD } from '@/components/button-styles'
import { ColourDropper } from '@/components/ColourDropper'
import { Modal } from '@/components/Modal'
import { PaintSymbols } from '@/components/PaintSymbols'

/** A paint as /api/search returns it. */
export interface FoundPaint {
  id: string
  name: string
  code: string | null
  brand: string
  range: string | null
  hex: string
  type: string | null
  finish: string | null
}

/**
 * Search the catalogue and pick a paint, to add it to a palette. Uses the same search as the
 * header. Paints already in the palette are shown but cannot be picked.
 */
export function PaintSearchDialog({
  open,
  onClose,
  onPick,
  exclude,
  title = 'Add a paint',
  pickedLabel = 'In the palette',
}: {
  open: boolean
  onClose: () => void
  onPick: (paint: FoundPaint) => void
  exclude: readonly string[]
  title?: string
  /** Shown in place of the brand for paints in exclude. */
  pickedLabel?: string
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {open && <PaintSearch onPick={onPick} exclude={exclude} pickedLabel={pickedLabel} dropper />}
    </Modal>
  )
}

/** The search box and results, for use inside another dialog. */
export function PaintSearch({
  onPick,
  exclude,
  pickedLabel,
  autoFocus = true,
  listClassName = 'h-[min(50vh,22rem)]',
  dropper = false,
}: {
  onPick: (paint: FoundPaint) => void
  exclude: readonly string[]
  pickedLabel: string
  autoFocus?: boolean
  listClassName?: string
  /** Adds a colour dropper and pick-from-a-photo, which search by the picked colour. */
  dropper?: boolean
}) {
  const inputId = useId()
  const [q, setQ] = useState('')
  const [results, setResults] = useState<FoundPaint[] | null>(null)

  useEffect(() => {
    const query = q.trim()
    if (!query) return
    const abort = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: abort.signal })
        if (!res.ok) return
        const data = (await res.json()) as { results: Array<{ kind: string } & FoundPaint> }
        setResults(data.results.filter((r) => r.kind === 'paint'))
      } catch {
        // Aborted by the next keystroke, or offline: keep the last results.
      }
    }, 150)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [q])

  // An empty box shows the hint, not the last results.
  const shown = q.trim() ? results : null

  const input = (
    <input
      id={inputId}
      type="search"
      value={q}
      onChange={(e) => setQ(e.target.value)}
      // Inside a form, Enter would submit it. Searching happens as you type.
      onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
      placeholder={dropper ? 'Name, code, brand or #hex' : 'Paint name, code or brand'}
      autoFocus={autoFocus}
      autoComplete="off"
      className={FIELD}
    />
  )

  return (
    <div>
      <label htmlFor={inputId} className="sr-only">
        Search paints
      </label>
      {dropper ? <ColourDropper onPick={setQ}>{input}</ColourDropper> : input}
      <div className={`-mx-2 mt-3 overflow-auto px-2 ${listClassName}`}>
        {shown === null ? (
          <p className="px-2 py-6 text-center text-sm text-neutral-500">
            {dropper ? 'Type to search all paints, or pick a colour to find the nearest.' : 'Type to search all paints.'}
          </p>
        ) : shown.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-neutral-500">No paints found.</p>
        ) : (
          <ul className="space-y-0.5">
            {shown.map((p) => {
              const inPalette = exclude.includes(p.id)
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={inPalette}
                    onClick={() => onPick(p)}
                    className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
                  >
                    <span aria-hidden="true" className="size-9 shrink-0 rounded-lg ring-1 ring-black/10 dark:ring-white/10" style={{ backgroundColor: p.hex }} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-medium">
                        <span className="truncate">{p.name}</span>
                        <PaintSymbols type={p.type} finish={p.finish} size="size-3.5" />
                      </span>
                      <span className="block truncate text-xs text-neutral-500">
                        {inPalette ? pickedLabel : [p.brand, p.code].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
