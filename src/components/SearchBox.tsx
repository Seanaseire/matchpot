'use client'

import { useRouter } from 'next/navigation'
import { useId, useRef, useState } from 'react'

import { ColourWheelDialog } from '@/components/ColourWheelDialog'
import { DropperIcon } from '@/components/EyeDropperButton'
import { PaintSymbols } from '@/components/PaintSymbols'
import { isHex, normaliseHex } from '@/lib/colour/convert'
import { MAX_QUERY_LENGTH } from '@/lib/search'

type Result =
  | { kind: 'colour'; hex: string }
  | { kind: 'brand'; id: string; name: string; count: number }
  | {
      kind: 'paint'
      id: string
      name: string
      code: string | null
      brand: string
      range: string | null
      hex: string
      type: string | null
      finish: string | null
    }

const hrefFor = (r: Result) => (r.kind === 'colour' ? `/colour/${r.hex.slice(1)}` : r.kind === 'brand' ? `/brands/${r.id}` : `/paints/${r.id}`)
const DEBOUNCE_MS = 150

/** One box for a hex value, a paint name, a code, or details such as brand or range. */
const SIZES = {
  // Home page: large and frosted, over the paint grid.
  large: {
    icon: 'left-6 size-6',
    dropper: 'right-5 p-2',
    dropperIcon: 'size-6',
    input:
      'rounded-full border ring-1 ring-black/5 dark:ring-white/10 border-white/70 bg-white/80 dark:border-white/10 dark:bg-neutral-900/75 py-5 pr-16 pl-16 text-xl shadow-[0_20px_60px_-10px_rgba(0,0,0,0.45)] backdrop-blur-xl focus:bg-white/90 focus:ring-4 focus:ring-white/60 dark:focus:bg-neutral-900/85 dark:focus:ring-white/20 sm:py-6 sm:text-2xl',
  },
  // Page header: smaller, on a plain background.
  compact: {
    icon: 'left-4 size-5',
    dropper: 'right-3 p-1.5',
    dropperIcon: 'size-5',
    input:
      'rounded-full border ring-1 ring-black/5 dark:ring-white/10 border-neutral-300 dark:border-neutral-700 bg-white py-2.5 pr-12 pl-12 dark:bg-neutral-900 text-base shadow-sm focus:border-neutral-500 focus:ring-4 focus:ring-neutral-200 dark:focus:ring-neutral-800',
  },
  // Desktop header (design C): no box, just a line under the text.
  line: {
    icon: 'left-0 size-4',
    dropper: 'right-0 p-1',
    dropperIcon: 'size-4',
    input:
      'border-b border-neutral-300 bg-transparent py-1.5 pr-8 pl-7 text-sm focus:border-neutral-900 dark:border-neutral-700 dark:focus:border-neutral-100',
  },
  // Desktop home page (design C): large text over a heavy line.
  hero: {
    icon: 'left-0 size-6',
    dropper: 'right-0 p-1.5',
    dropperIcon: 'size-6',
    input:
      'border-b-2 border-neutral-900 bg-transparent py-3 pr-12 pl-10 text-lg md:text-xl dark:border-neutral-100',
  },
} as const

export function SearchBox({ autoFocus = false, size = 'large' }: { autoFocus?: boolean; size?: keyof typeof SIZES }) {
  const styles = SIZES[size]
  const router = useRouter()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Result[]>([])
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState(false)
  const [searched, setSearched] = useState(false)
  const [wheelOpen, setWheelOpen] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const request = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)

  function fetchResults(q: string) {
    if (timer.current) clearTimeout(timer.current)
    request.current?.abort()
    if (!q.trim()) {
      setResults([])
      setSearched(false)
      return
    }
    timer.current = setTimeout(async () => {
      const controller = new AbortController()
      request.current = controller
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&brands=1`, { signal: controller.signal })
        if (!res.ok) return
        const data = (await res.json()) as { results: Result[] }
        setResults(data.results)
        setActive(-1)
        setSearched(true)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setResults([])
      }
    }, DEBOUNCE_MS)
  }

  /** A colour picked in the dialog (wheel or dropper) goes in the box as a hex, which lists the nearest paints. */
  function pickColour(hex: string, focus = true) {
    setQuery(hex)
    setOpen(true)
    fetchResults(hex)
    if (focus) input.current?.focus()
  }

  function go(r: Result | undefined) {
    if (!r) return
    setOpen(false)
    router.push(hrefFor(r))
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[active] ?? results[0])
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    }
  }

  const showList = open && query.trim() !== '' && searched
  const optionId = (i: number) => `${listId}-option-${i}`

  return (
    <div className="relative">
      <div className="relative">
        <label htmlFor={`${listId}-input`} className="sr-only">
          Search paints by name, code, brand or hex colour
        </label>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 text-neutral-500 ${styles.icon}`}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id={`${listId}-input`}
          ref={input}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          maxLength={MAX_QUERY_LENGTH}
          placeholder="Paint name, code, brand or #hex"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            fetchResults(e.target.value)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={`w-full text-neutral-900 transition outline-none placeholder:text-neutral-500 dark:text-neutral-100 dark:placeholder:text-neutral-400 ${styles.input}`}
        />
        <button
          type="button"
          onClick={() => setWheelOpen(true)}
          aria-label="Pick a colour"
          title="Pick a colour"
          className={`absolute top-1/2 z-10 grid -translate-y-1/2 place-items-center rounded-full text-neutral-500 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:text-neutral-100 dark:focus-visible:outline-white ${styles.dropper}`}
        >
          <DropperIcon className={styles.dropperIcon} />
        </button>
      </div>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-3 max-h-[60vh] overflow-auto rounded-3xl border border-white/70 bg-white/85 py-2 dark:border-white/10 dark:bg-neutral-900/90 shadow-[0_20px_60px_-10px_rgba(0,0,0,0.45)] ring-1 ring-black/5 backdrop-blur-xl dark:ring-white/10"
        >
          {results.length === 0 && (
            <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-6 py-3 text-neutral-600 dark:text-neutral-400">
              No paints found
              <a
                href="/submit"
                // mousedown, as for the options: the input's blur would close the list first.
                onMouseDown={(e) => {
                  e.preventDefault()
                  setOpen(false)
                  router.push('/submit')
                }}
                className="text-sm font-medium text-neutral-900 underline underline-offset-4 dark:text-neutral-100"
              >
                Submit a paint
              </a>
            </li>
          )}
          {results.map((r, i) => (
            <li
              key={r.kind === 'colour' ? 'colour' : r.kind === 'brand' ? `brand-${r.id}` : r.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: the input's blur would close the list before a click lands.
              onMouseDown={(e) => {
                e.preventDefault()
                go(r)
              }}
              onMouseEnter={() => setActive(i)}
              className={`mx-2 flex cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 ${i === active ? 'bg-black/5 dark:bg-white/10' : ''}`}
            >
              {r.kind === 'brand' ? (
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md border border-neutral-300 text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
                  <svg viewBox="0 0 24 24" className="size-4" fill="currentColor">
                    <rect x="3" y="3" width="8" height="8" rx="1.5" />
                    <rect x="13" y="3" width="8" height="8" rx="1.5" />
                    <rect x="3" y="13" width="8" height="8" rx="1.5" />
                    <rect x="13" y="13" width="8" height="8" rx="1.5" />
                  </svg>
                </span>
              ) : (
                <span
                  className="size-8 shrink-0 rounded-md border border-neutral-300 dark:border-neutral-700"
                  style={{ backgroundColor: r.hex }}
                />
              )}
              {r.kind === 'brand' ? (
                <span>
                  <span className="font-medium">{r.name}</span>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400">
                    Brand, {r.count} {r.count === 1 ? 'colour' : 'colours'}
                  </span>
                </span>
              ) : r.kind === 'colour' ? (
                <span>
                  <span className="font-medium">Colour {r.hex}</span>
                  <span className="block text-sm text-neutral-600 dark:text-neutral-400">Find the nearest paints</span>
                </span>
              ) : (
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{r.name}</span>
                    <PaintSymbols type={r.type} finish={r.finish} />
                  </span>
                  <span className="block truncate text-sm text-neutral-600 dark:text-neutral-400">
                    {[r.brand, r.code, r.range].filter(Boolean).join(' · ')}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <ColourWheelDialog
        open={wheelOpen}
        onClose={() => setWheelOpen(false)}
        initial={isHex(query) ? normaliseHex(query)! : '#FF0000'}
        // The dialog gives focus back to the wheel button as it closes, so the box takes it after that.
        onPick={(hex) => {
          pickColour(hex, false)
          setTimeout(() => input.current?.focus(), 0)
        }}
      />
    </div>
  )
}
