'use client'

import Link from 'next/link'
import { useId, useMemo, useState, useTransition } from 'react'

import { BUTTON, PRIMARY, TEXT_BUTTON } from '@/components/button-styles'
import { ImportPaintList } from '@/components/ImportPaintList'
import { Modal } from '@/components/Modal'
import { PaintSearch, type FoundPaint } from '@/components/PaintSearchDialog'
import { PaintSymbols } from '@/components/PaintSymbols'
import { addToCollection, removeFromCollection } from '@/server/actions/collection'
import type { ActionResult } from '@/server/actions/user'
import type { CollectionPaint } from '@/server/queries/collection'

/** The toggle for paints with no range. */
const OTHER = 'Other'

const byBrandThenName = (a: CollectionPaint, b: CollectionPaint) =>
  a.brandName.localeCompare(b.brandName) || a.name.localeCompare(b.name)

/**
 * The collection, grouped by brand, with a filter and "Add paints": a search, which stays open so
 * several paints can be added in a row, or a CSV list to import (ImportPaintList). Changes show at once; a failed save
 * puts the list back and says why.
 */
export function CollectionView({ initial, missing, brandNames }: { initial: CollectionPaint[]; missing: number; brandNames: string[] }) {
  const filterId = useId()
  const [paints, setPaints] = useState(initial)
  const [filter, setFilter] = useState('')
  // Range toggles per brand: the ranges picked for each brand name. None picked shows them all.
  const [rangeFilter, setRangeFilter] = useState<Record<string, string[]>>({})
  const [searching, setSearching] = useState(false)
  const [tab, setTab] = useState<'search' | 'import'>('search')
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  function change(next: CollectionPaint[], save: () => Promise<ActionResult>) {
    const before = paints
    setPaints(next)
    setError(null)
    startTransition(async () => {
      const result = await save()
      if (!result.ok) {
        setPaints(before)
        setError(result.error)
      }
    })
  }

  // Paints already owned show as disabled in the search, so p is new.
  function add(p: FoundPaint) {
    const item: CollectionPaint = {
      id: p.id,
      name: p.name,
      brandName: p.brand,
      range: p.range,
      code: p.code,
      hex: p.hex,
      type: p.type,
      finish: p.finish,
    }
    change([...paints, item].sort(byBrandThenName), () => addToCollection(p.id))
  }

  function remove(p: CollectionPaint) {
    change(
      paints.filter((x) => x.id !== p.id),
      () => removeFromCollection(p.id),
    )
  }

  const groups = useMemo(() => {
    const words = filter.toLowerCase().split(/\s+/).filter(Boolean)
    const shown = words.length
      ? paints.filter((p) => {
          const text = [p.name, p.brandName, p.code, p.range, p.hex].filter(Boolean).join(' ').toLowerCase()
          return words.every((w) => text.includes(w))
        })
      : paints
    const map = new Map<string, CollectionPaint[]>()
    for (const p of shown) map.set(p.brandName, [...(map.get(p.brandName) ?? []), p])
    return [...map.entries()].map(([brand, items]) => {
      // The ranges of this brand's paints (after the text filter), with counts, for the toggles.
      const counts = new Map<string, number>()
      for (const p of items) counts.set(p.range ?? OTHER, (counts.get(p.range ?? OTHER) ?? 0) + 1)
      const ranges = [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
      const picked = rangeFilter[brand]
      const visible = picked?.length ? items.filter((p) => picked.includes(p.range ?? OTHER)) : items
      return { brand, items: visible, total: items.length, ranges, picked: picked ?? [] }
    })
  }, [paints, filter, rangeFilter])

  function toggleRange(brand: string, range: string) {
    setRangeFilter((now) => {
      const was = now[brand] ?? []
      const next = was.includes(range) ? was.filter((r) => r !== range) : [...was, range]
      return { ...now, [brand]: next }
    })
  }

  const brandCount = new Set(paints.map((p) => p.brandName)).size

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">My collection</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {paints.length === 0
              ? 'The paints you own. Only you can see them.'
              : `${paints.length} ${paints.length === 1 ? 'paint' : 'paints'} from ${brandCount} ${brandCount === 1 ? 'brand' : 'brands'}. Only you can see them.`}
          </p>
        </div>
        <button type="button" onClick={() => setSearching(true)} className={PRIMARY}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
          Add paints
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {missing > 0 && (
        <p className="mt-4 text-sm text-neutral-600 dark:text-neutral-400">
          {missing === 1 ? 'One paint is' : `${missing} paints are`} no longer in the catalogue and{' '}
          {missing === 1 ? 'is' : 'are'} not shown.
        </p>
      )}

      {paints.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-neutral-300 p-10 text-center dark:border-neutral-700">
          <p className="font-medium">No paints yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-400">
            Add paints here by searching, or with &ldquo;Add to collection&rdquo; on any paint page.
          </p>
          <button type="button" onClick={() => setSearching(true)} className={`${BUTTON} mt-5`}>
            Add paints
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 max-w-sm">
            <label htmlFor={filterId} className="sr-only">
              Filter your collection
            </label>
            <input
              id={filterId}
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by name, brand or code"
              className="w-full border-b border-neutral-300 bg-transparent py-2 text-base outline-none placeholder:text-neutral-500 focus:border-neutral-900 sm:text-sm dark:border-neutral-700 dark:focus:border-neutral-100"
            />
          </div>
          {groups.length === 0 && <p className="mt-6 text-sm text-neutral-600 dark:text-neutral-400">No paints match that.</p>}
          {groups.map(({ brand, items, total, ranges, picked }) => (
            <section key={brand} aria-label={brand} className="mt-8">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 aria-label={`${brand}, ${total} ${total === 1 ? 'paint' : 'paints'}`} className="flex items-baseline gap-2 text-lg font-semibold">
                  {brand}
                  <span className="text-sm font-normal text-neutral-500">{total}</span>
                </h2>
                {/* Per brand: only when its paints come from more than one range. */}
                {ranges.length > 1 && (
                  <div role="group" aria-label={`Filter ${brand} by range`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                    {ranges.map(([range, n]) => {
                      const on = picked.includes(range)
                      return (
                        <button
                          key={range}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggleRange(brand, range)}
                          className={`rounded px-0.5 underline-offset-4 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:text-neutral-100 dark:focus-visible:outline-white ${
                            on ? 'font-semibold text-neutral-900 underline dark:text-neutral-100' : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {range} <span className="tabular-nums">{n}</span>
                        </button>
                      )
                    })}
                    {picked.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setRangeFilter((now) => ({ ...now, [brand]: [] }))}
                        className="rounded px-0.5 text-neutral-500 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                      >
                        Show all
                      </button>
                    )}
                  </div>
                )}
              </div>
              {items.length === 0 && <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">None in those ranges.</p>}
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {items.map((p) => (
                  <li key={p.id} className="group relative">
                    <Link
                      href={`/paints/${p.id}`}
                      className="block rounded-xl transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:border-neutral-800 dark:focus-visible:outline-white"
                    >
                      <span aria-hidden="true" className="block h-20 rounded-xl" style={{ backgroundColor: p.hex }} />
                      <span className="block px-0.5 pt-2">
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          <span className="truncate">{p.name}</span>
                          <PaintSymbols type={p.type} finish={p.finish} size="size-3.5" />
                        </span>
                        <span className="block truncate text-xs text-neutral-500">
                          {[p.code, p.range].filter(Boolean).join(' · ') || p.hex}
                        </span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(p)}
                      aria-label={`Remove ${p.name} from my collection`}
                      title="Remove from my collection"
                      className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-white/90 text-neutral-700 shadow-sm ring-1 ring-black/10 transition hover:bg-white hover:text-red-700 focus-visible:outline-2 focus-visible:outline-neutral-900 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 dark:bg-neutral-900/90 dark:text-neutral-200 dark:hover:text-red-400"
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                        <path d="M6 6l12 12M18 6 6 18" />
                      </svg>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <Modal open={searching} onClose={() => { setSearching(false); setTab('search') }} title="Add paints to my collection">
        {searching && (
          <>
            <div role="tablist" aria-label="How to add" className="-mt-1 mb-4 flex gap-1 border-b border-neutral-200 dark:border-neutral-800">
              {(['search', 'import'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`${TEXT_BUTTON} -mb-px rounded-none border-b-2 ${tab === t ? 'border-neutral-900 text-neutral-900 dark:border-white dark:text-white' : 'border-transparent'}`}
                >
                  {t === 'search' ? 'Search' : 'Import a list'}
                </button>
              ))}
            </div>
            {tab === 'search' ? (
              <PaintSearch onPick={add} exclude={paints.map((p) => p.id)} pickedLabel="In my collection" />
            ) : (
              <ImportPaintList
                brandNames={brandNames}
                have={new Set(paints.map((p) => p.id))}
                onAdded={(added) => {
                  // The import leaves out paints already owned.
                  setPaints((now) => [...now, ...added].sort(byBrandThenName))
                  setSearching(false)
                  setTab('search')
                }}
              />
            )}
          </>
        )}
      </Modal>
    </div>
  )
}
