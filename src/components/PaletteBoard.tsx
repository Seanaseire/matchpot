'use client'

import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { TEXT_BUTTON } from '@/components/button-styles'
import { PaintSearchDialog, type FoundPaint } from '@/components/PaintSearchDialog'
import { PaintSymbols } from '@/components/PaintSymbols'
import { Chevron, Icon, LockIcon } from '@/components/palette-icons'
import { PaletteSlotMenu, useIsDesktop } from '@/components/PaletteSlotMenu'
import { SavePaletteButton, type Saver } from '@/components/SavePaletteButton'
import { legibleOpacity, textColourOn } from '@/lib/colour/contrast'
import { HARMONIES } from '@/lib/colour/harmony'
import { MAX_PALETTE_SIZE, MIN_PALETTE_SIZE } from '@/lib/colour/palette'
import { randomSeed } from '@/lib/gradient'
import { paletteHref, type HarmonyChoice } from '@/lib/palette-url'
import type { BoardPalette, NearestPaint } from '@/server/palette'

/** How long a column takes to slide into its new place, in milliseconds. */
const SLIDE_MS = 160

/**
 * Asks the server to build a palette. The generator's URLs and the API's are the same shape, so
 * the query is built with paletteHref and only the path differs (src/lib/palette-url.ts).
 *
 * `ok: false` covers both a failed request and a network error, and the callers leave the
 * palette on screen when they see it. A successful request can still carry a null palette, which
 * means the chosen brands or owned paints were too few to fill one.
 */
type PaletteReply = { ok: true; palette: BoardPalette | null } | { ok: false }

async function requestPalette(query: string): Promise<PaletteReply> {
  try {
    const res = await fetch(query.replace('/palette', '/api/palette'))
    if (!res.ok) return { ok: false }
    const data = (await res.json()) as { palette: BoardPalette | null }
    return { ok: true, palette: data.palette }
  } catch {
    // Leave the current palette in place when the request fails. The toolbar does not yet show
    // a separate network-error state.
    return { ok: false }
  }
}

/**
 * Slides a column from `from` pixels away to where it now is, so a column that has been
 * reordered (or let go of) glides rather than jumps. Does nothing where the browser cannot
 * animate, or the visitor has asked for less motion.
 */
function slideFrom(el: HTMLElement, from: number) {
  if (Math.abs(from) < 1 || typeof el.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  el.animate([{ transform: `translateX(${from}px)` }, { transform: 'translateX(0)' }], { duration: SLIDE_MS, easing: 'ease-out' })
}

interface Props {
  /** The first palette. Null when the chosen brands have too few paints. */
  initial: BoardPalette | null
  harmony: HarmonyChoice
  brands: string[]
  /** Brands left out. */
  excludeBrands: string[]
  allBrands: Array<{ id: string; name: string }>
  /** Who is saving, and their projects. */
  saver: Saver
  /** Whether new colours come only from the viewer's collection. */
  own: boolean
}


/**
 * Palette columns with lock buttons, and the harmony, brand, generate and link controls.
 * Everything happens on the page: the address bar does not change. The Link button holds the
 * URL of the palette on screen, to copy and share.
 */
export function PaletteBoard({ initial, harmony: initialHarmony, brands: initialBrands, excludeBrands: initialExcluded, allBrands, saver, own: initialOwn }: Props) {
  const [palette, setPalette] = useState(initial)
  const [harmony, setHarmony] = useState(initialHarmony)
  const [brands, setBrands] = useState(initialBrands)
  const [excluded, setExcluded] = useState(initialExcluded)
  const [own, setOwn] = useState(initialOwn)
  const [busy, setBusy] = useState(false)
  /**
   * Set when a request did not get through, so the board can say so. A request that does get
   * through but cannot make a palette is a different thing: it comes back with no palette, and
   * the board already explains that below, with what to change.
   */
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const desktop = useIsDesktop()
  // Only the newest request may update the palette, if several are in flight.
  const latest = useRef(0)

  const slots = palette?.slots ?? []
  const locked = slots.flatMap((s, i) => (s.locked ? [i] : []))
  const shareHref = palette
    ? paletteHref({ paints: slots.map((s) => s.id), locked, harmony, made: palette.made ?? undefined, brands, excludeBrands: excluded })
    : paletteHref({ harmony, brands, excludeBrands: excluded })

  // Build a new palette on the server (it holds the paint catalogue), keeping locked colours.
  const generate = useCallback(
    async (change: { harmony?: HarmonyChoice; brands?: string[]; excludeBrands?: string[]; own?: boolean } = {}) => {
      const nextHarmony = change.harmony ?? harmony
      const nextBrands = change.brands ?? brands
      const nextExcluded = change.excludeBrands ?? excluded
      const nextOwn = change.own ?? own
      setHarmony(nextHarmony)
      setBrands(nextBrands)
      setExcluded(nextExcluded)
      setOwn(nextOwn)
      const request = ++latest.current
      setBusy(true)
      setFailed(false)
      try {
        const query = paletteHref({
          paints: palette?.slots.map((s) => s.id),
          locked: palette?.slots.flatMap((s, i) => (s.locked ? [i] : [])),
          harmony: nextHarmony,
          brands: nextBrands,
          excludeBrands: nextExcluded,
          own: nextOwn,
          gen: randomSeed(),
        })
        const reply = await requestPalette(query)
        if (request !== latest.current) return
        if (reply.ok) setPalette(reply.palette)
        else setFailed(true)
      } finally {
        if (request === latest.current) setBusy(false)
      }
    },
    [harmony, brands, excluded, own, palette],
  )

  // Space generates, as in other palette tools, unless the reader is typing or on a control.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.code !== 'Space' || e.repeat) return
      if ((e.target as HTMLElement).closest('input, select, textarea, button, a, summary, [contenteditable]')) return
      e.preventDefault()
      void generate()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [generate])

  // Nearest paints per colour, by paint id, while comparing, and which one is shown.
  const [nearest, setNearest] = useState<Record<string, NearestState>>({})
  const [previewAt, setPreviewAt] = useState<Record<string, number>>({})

  async function toggleNearest(id: string) {
    setPreviewAt((p) => without(p, id))
    if (nearest[id]) {
      setNearest((n) => without(n, id))
      return
    }
    setNearest((n) => ({ ...n, [id]: 'loading' }))
    const q = new URLSearchParams({ id, exclude: slots.filter((s) => s.id !== id).map((s) => s.id).join(',') })
    if (brands.length) q.set('b', brands.join(','))
    if (excluded.length) q.set('xb', excluded.join(','))
    if (own) q.set('own', '1')
    try {
      const res = await fetch(`/api/palette/nearest?${q}`)
      const data = res.ok ? ((await res.json()) as { nearest: NearestPaint[] }) : null
      setNearest((n) => (n[id] ? { ...n, [id]: data ? data.nearest : 'error' } : n))
    } catch {
      setNearest((n) => (n[id] ? { ...n, [id]: 'error' } : n))
    }
  }

  /** Puts a nearest paint in place of colour `i`, locked, since it was chosen. */
  function swapIn(i: number, p: NearestPaint) {
    if (!palette || palette.slots.some((s) => s.id === p.id)) return
    const slot = { id: p.id, name: p.name, brandName: p.brandName, code: p.code, hex: p.hex, type: p.type, finish: p.finish }
    const old = palette.slots[i]?.id
    setPalette({ ...palette, slots: palette.slots.map((s, j) => (j === i ? { ...slot, locked: true } : s)) })
    if (old) {
      setNearest((n) => without(n, old))
      setPreviewAt((n) => without(n, old))
    }
  }

  function toggleLock(i: number) {
    setPalette((p) => p && { ...p, slots: p.slots.map((s, j) => (j === i ? { ...s, locked: !s.locked } : s)) })
  }

  /** Each tap moves a brand on: unselected, then selected (only these), then excluded (never these). */
  function toggleBrand(id: string) {
    if (brands.includes(id)) {
      void generate({ brands: brands.filter((b) => b !== id), excludeBrands: [...excluded, id] })
    } else if (excluded.includes(id)) {
      void generate({ excludeBrands: excluded.filter((b) => b !== id) })
    } else {
      void generate({ brands: [...brands, id] })
    }
  }

  // The colour menus only show with a palette, and Remove is disabled at MIN_PALETTE_SIZE.
  function removeColour(i: number) {
    setPalette((p) => ({ ...p!, slots: p!.slots.filter((_, j) => j !== i) }))
  }

  // Callers give a new place in range: the move items are disabled at the ends, and a drag only
  // moves to a different column.
  function moveColour(from: number, to: number) {
    // Where each column is now, so the layout effect below can slide them from there.
    positions.current = new Map([...columnEls.current].map(([id, el]) => [id, el.getBoundingClientRect().left]))
    setPalette((p) => {
      const next = [...p!.slots]
      const [moved] = next.splice(from, 1)
      next.splice(to, 0, moved!)
      return { ...p!, slots: next }
    })
  }

  // Ask the server for one more colour that fits the harmony, and put it at `at`. Every current colour is sent as locked, so none of them change, then their own lock
  // states are put back.
  // From a colour's menu, so there is a palette; the item is disabled when it is full.
  async function addColour(at: number) {
    const current = palette!.slots
    const request = ++latest.current
    setBusy(true)
    setFailed(false)
    try {
      const query = paletteHref({
        paints: current.map((s) => s.id),
        locked: current.map((_, i) => i),
        size: current.length + 1,
        harmony: palette!.made ?? harmony,
        brands,
        excludeBrands: excluded,
        own,
        gen: randomSeed(),
      })
      const res = await requestPalette(query)
      if (request !== latest.current) return
      if (!res.ok) {
        setFailed(true)
        return
      }
      const added = res.palette?.slots[current.length]
      if (added) {
        const slotsWithNew = [...current]
        slotsWithNew.splice(at, 0, { ...added, locked: false })
        setPalette({ ...palette!, slots: slotsWithNew })
      }
    } finally {
      if (request === latest.current) setBusy(false)
    }
  }

  // A paint chosen by search goes at the end, locked, so Generate keeps it.
  const [searching, setSearching] = useState(false)
  // Add is disabled without a palette or when it is full, and the search shows paints already
  // in the palette as disabled.
  function addFound(p: FoundPaint) {
    setSearching(false)
    setPalette((cur) => ({
      ...cur!,
      slots: [...cur!.slots, { id: p.id, name: p.name, brandName: p.brand, code: p.code, hex: p.hex, type: p.type, finish: p.finish, locked: true }],
    }))
  }

  // Drag to reorder (mouse, desktop). The column itself follows the pointer, at full colour, and the
  // others move aside as it passes them. The move buttons do the same for touch and keyboard.
  // Columns are equal widths, so moving one place shifts the dragged column by one width.
  const board = useRef<HTMLOListElement>(null)
  const drag = useRef<{ id: string; pointerId: number; startX: number; width: number; moved: boolean; dx: number } | null>(null)
  // The column elements by paint id, and where they were before a reorder.
  const columnEls = useRef(new Map<string, HTMLLIElement>())
  const positions = useRef<Map<string, number> | null>(null)
  // Which column is lifted. Only the fact of being lifted is state, because that changes the
  // column's classes; the offset itself is written straight to the element in onColumnPointerMove,
  // so a drag does not re-render the board on every pointer move.
  const [liftedId, setLiftedId] = useState<string | null>(null)
  const justDragged = useRef(false)

  /** Shifts the dragged column without a render. React does not set transform, so it leaves it. */
  function setDragOffset(id: string, dx: number | null) {
    const el = columnEls.current.get(id)
    if (el) el.style.transform = dx === null ? '' : `translateX(${dx}px)`
  }

  function onColumnPointerDown(e: React.PointerEvent<HTMLLIElement>, id: string) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !desktop) return
    if ((e.target as HTMLElement).closest('button, input, [role="menu"]')) return
    e.preventDefault() // no text selection or native link drag
    drag.current = { id, pointerId: e.pointerId, startX: e.clientX, width: e.currentTarget.offsetWidth, moved: false, dx: 0 }
  }

  function onColumnPointerMove(e: React.PointerEvent<HTMLLIElement>) {
    const d = drag.current
    if (!d || d.pointerId !== e.pointerId) return
    let dx = e.clientX - d.startX
    if (!d.moved) {
      if (Math.abs(dx) < 5) return
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
      setLiftedId(d.id)
    }
    const from = slots.findIndex((s) => s.id === d.id)
    // The board is on the page whenever there are columns to drag.
    const left = board.current!.getBoundingClientRect().left
    const to = Math.max(0, Math.min(slots.length - 1, Math.floor((e.clientX - left) / d.width)))
    if (from >= 0 && to !== from) {
      moveColour(from, to)
      d.startX += (to - from) * d.width
      dx = e.clientX - d.startX
    }
    d.dx = dx
    setDragOffset(d.id, dx)
  }

  // After a reorder, the other columns slide from where they were. Moving a column in the page
  // drops its pointer capture (in some browsers), which would let the columns under the pointer
  // flash their hover controls as it passes, so the dragged column takes the capture again.
  useLayoutEffect(() => {
    const before = positions.current
    if (!before) return
    positions.current = null
    const held = drag.current?.moved ? drag.current : null
    for (const [id, el] of columnEls.current) {
      if (id !== held?.id) slideFrom(el, before.get(id)! - el.getBoundingClientRect().left)
    }
    if (held) columnEls.current.get(held.id)!.setPointerCapture(held.pointerId)
  }, [palette])

  function onColumnPointerUp() {
    if (drag.current?.moved) {
      // The click that ends a drag should not open the paint's page.
      justDragged.current = true
      setTimeout(() => (justDragged.current = false), 0)
      // Let go part way across a column: glide into place rather than jump.
      setDragOffset(drag.current.id, null)
      slideFrom(columnEls.current.get(drag.current.id)!, drag.current.dx)
    }
    drag.current = null
    setLiftedId(null)
  }

  async function copyLink(e: React.MouseEvent) {
    e.preventDefault()
    try {
      await navigator.clipboard.writeText(new URL(shareHref, window.location.origin).href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // No clipboard access: open the link instead, so it can be copied from the address bar.
      window.location.href = shareHref
    }
  }

  const madeName = HARMONIES.find((h) => h.id === (harmony === 'any' ? palette?.made : harmony))?.name

  // The brand checklist, shared by the phone and desktop toolbars.
  const brandsPanel = (
    <div className="absolute left-0 z-20 mt-2 w-60 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl dark:border-neutral-800 dark:bg-neutral-900">
      <button
        type="button"
        onClick={() => void generate({ brands: [], excludeBrands: [] })}
        className="w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
      >
        All brands
      </button>
      <ul className="max-h-72 overflow-auto">
        {allBrands.map((b) => {
          const state = brands.includes(b.id) ? 'selected' : excluded.includes(b.id) ? 'excluded' : 'off'
          return (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => toggleBrand(b.id)}
                aria-label={`${b.name}: ${state === 'selected' ? 'only use' : state === 'excluded' ? 'excluded' : 'not chosen'}`}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <span
                  aria-hidden="true"
                  className={`grid size-4 shrink-0 place-items-center rounded border ${
                    state === 'selected'
                      ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900'
                      : state === 'excluded'
                        ? 'border-red-700 bg-red-700 text-white dark:border-red-500 dark:bg-red-500'
                        : 'border-neutral-400 dark:border-neutral-600'
                  }`}
                >
                  {state !== 'off' && (
                    <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round">
                      <path d={state === 'selected' ? 'm5 12 5 5 9-10' : 'M6 6l12 12M18 6 6 18'} />
                    </svg>
                  )}
                </span>
                <span className={state === 'excluded' ? 'text-neutral-500 line-through' : ''}>{b.name}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="border-t border-neutral-200 px-3 pt-2 pb-1 text-xs text-neutral-500 dark:border-neutral-800">
        Tap once to use only that brand, again to leave it out.
      </p>
    </div>
  )

  const included = allBrands.filter((b) => brands.includes(b.id))
  const brandsLabel =
    (included.length === 0 ? 'All brands' : included.length === 1 ? included[0]!.name : `${included.length} brands`) +
    (excluded.length ? ` (−${excluded.length})` : '')

  // Design C "Quiet": a thin line of text controls under the header. No boxes; Generate is the
  // only filled button. On phones the actions wrap to a second line and show as icons only.
  const quietToolbar = (
    <div className="flex flex-wrap items-center gap-x-1 border-b border-neutral-200 px-2 py-1 md:px-6 md:py-1.5 dark:border-neutral-800">
      <label className="relative flex items-center">
        <span className="sr-only">Harmony</span>
        <select
          value={harmony}
          onChange={(e) => void generate({ harmony: e.target.value as HarmonyChoice })}
          className="field-sizing-content cursor-pointer appearance-none rounded-md bg-transparent py-1.5 pr-6 pl-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-neutral-900 dark:bg-neutral-950 dark:focus-visible:outline-white"
        >
          <option value="random">Random</option>
          <option value="any">Any harmony{harmony === 'any' && madeName ? ` (${madeName})` : ''}</option>
          {HARMONIES.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
        <Chevron className="pointer-events-none absolute right-1.5" />
      </label>
      <details className="relative">
        <summary className={`${TEXT_BUTTON} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
          {brandsLabel}
          <Chevron />
        </summary>
        {brandsPanel}
      </details>
      {saver.kind === 'account' && (
        <button
          type="button"
          onClick={() => void generate({ own: !own })}
          aria-pressed={own}
          title={own ? 'Use all paints' : 'Use only paints in my collection'}
          className={`${TEXT_BUTTON} ${own ? 'text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300' : ''}`}
        >
          {own && (
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12 5 5 9-10" />
            </svg>
          )}
          My paints
        </button>
      )}
      {/* On phones a full second row: icons on the left, Generate on the right. */}
      <div className="flex items-center gap-1 max-sm:mt-1 max-sm:w-full max-sm:border-t max-sm:border-neutral-200 max-sm:pt-1 sm:ml-auto max-sm:dark:border-neutral-800">
      <button
        type="button"
        onClick={() => setSearching(true)}
        disabled={!palette || slots.length >= MAX_PALETTE_SIZE}
        title={slots.length >= MAX_PALETTE_SIZE ? `A palette holds at most ${MAX_PALETTE_SIZE} colours` : 'Search for a paint to add'}
        className={TEXT_BUTTON}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="6" />
          <path d="m20 20-4.5-4.5" />
        </svg>
        <span className="max-sm:sr-only">Add</span>
      </button>
      <a href={shareHref} onClick={copyLink} title="Copy a link to this palette" className={TEXT_BUTTON} aria-live="polite">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1" />
          <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1" />
        </svg>
        <span className={copied ? '' : 'max-sm:sr-only'}>{copied ? 'Link copied' : 'Share'}</span>
      </a>
      <SavePaletteButton
        saver={saver}
        paintIds={slots.map((s) => s.id)}
        hexes={slots.map((s) => s.hex)}
        harmony={palette?.made ?? null}
        defaultName={`${madeName ?? 'New'} palette`}
        look="text"
      />
      <button
        type="button"
        onClick={() => void generate()}
        disabled={busy}
        aria-busy={busy}
        className="ml-auto rounded-full bg-neutral-900 px-4 py-1.5 text-sm font-semibold text-white sm:ml-3 hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
      >
        Generate
      </button>
      </div>
    </div>
  )
  return (
    <div className="flex flex-1 flex-col">
      {quietToolbar}
      {failed && (
        <p role="status" className="mt-4 px-4 text-sm text-neutral-700 md:px-6 dark:text-neutral-300">
          The palette could not be loaded. Try again.
        </p>
      )}
      {!palette ? (
        <p className="mt-8 px-4 text-neutral-700 md:px-6 dark:text-neutral-300">
          {own ? (
            <>
              Your collection does not have enough paints{brands.length > 0 ? ' from the chosen brands' : ''} for this
              palette. <Link href="/collection" className="underline hover:no-underline">Add paints to your collection</Link>,
              or turn off &ldquo;My paints&rdquo;.
            </>
          ) : (
            'The chosen brands do not have enough paints for a palette. Choose more brands.'
          )}
        </p>
      ) : (
        <ol ref={board} className="flex flex-1 flex-col overflow-hidden md:min-h-[28rem] md:flex-row">
          {slots.map((s, i) => {
            // While comparing on phones, the colour shows one of its nearest paints at full size.
            // On desktop the nearest paints are stacked above the original instead, which keeps its place at the bottom.
            const near = nearest[s.id]
            const list = Array.isArray(near) ? near : null
            const at = list ? Math.min(previewAt[s.id] ?? 0, Math.max(0, list.length - 1)) : 0
            const preview = desktop ? null : (list?.[at] ?? null)
            const stacked = desktop && list && list.length > 0 ? list : null
            const shown = preview ?? s
            const ink = textColourOn(shown.hex)
            const first = i === 0
            const last = i === slots.length - 1
            const full = slots.length >= MAX_PALETTE_SIZE
            const lifted = liftedId === s.id
            return (
              <li
                key={s.id}
                ref={(el) => {
                  if (el) columnEls.current.set(s.id, el)
                  else columnEls.current.delete(s.id)
                }}
                onPointerDown={(e) => onColumnPointerDown(e, s.id)}
                onPointerMove={onColumnPointerMove}
                onPointerUp={onColumnPointerUp}
                onPointerCancel={onColumnPointerUp}
                onClickCapture={(e) => {
                  if (justDragged.current) {
                    e.preventDefault()
                    e.stopPropagation()
                  }
                }}
                className={`group relative flex min-h-24 min-w-0 flex-1 flex-wrap items-center gap-3 p-4 md:p-6 md:basis-0 md:cursor-grab md:flex-col md:flex-nowrap md:items-stretch ${
                  stacked ? 'md:pt-0 md:pb-12' : 'md:justify-between md:pb-12'
                } ${lifted ? 'z-10 shadow-2xl md:cursor-grabbing' : ''}`}
                style={{ backgroundColor: shown.hex, color: ink }}
              >
                {stacked && <NearestStack paints={stacked} name={s.name} onUse={(p) => swapIn(i, p)} />}
                {/* On phones this wrapper and the menu use display: contents, so the row lays out the info,
                    lock, "..." and the opened actions itself (by the order classes). */}
                {/* On desktop the controls show on hover or focus, and stay while locked or comparing. */}
                <div
                  className={`contents md:flex md:shrink-0 md:items-start md:justify-between md:gap-1 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100 ${
                    s.locked || near ? '' : 'md:opacity-0'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleLock(i)}
                    aria-pressed={s.locked}
                    aria-label={s.locked ? `Unlock ${s.name}` : `Lock ${s.name}`}
                    title={s.locked ? 'Unlock' : 'Lock'}
                    className={`order-2 grid size-10 shrink-0 place-items-center rounded-full transition md:order-none ${
                      s.locked ? 'bg-black/25 opacity-100' : 'bg-black/10 opacity-70 hover:opacity-100'
                    } focus-visible:outline-2 focus-visible:outline-current`}
                  >
                    <LockIcon locked={s.locked} />
                  </button>
                  <PaletteSlotMenu
                    name={s.name}
                    items={[
                      {
                        label: 'Move left',
                        phoneLabel: 'Move up',
                        icon: <Icon d="m15 6-6 6 6 6" />,
                        phoneIcon: <Icon d="m6 15 6-6 6 6" />,
                        onSelect: () => moveColour(i, i - 1),
                        disabled: first,
                      },
                      {
                        label: 'Move right',
                        phoneLabel: 'Move down',
                        icon: <Icon d="m9 6 6 6-6 6" />,
                        phoneIcon: <Icon d="m6 9 6 6 6-6" />,
                        onSelect: () => moveColour(i, i + 1),
                        disabled: last,
                      },
                      {
                        // A new colour goes after this one: to the right of a column on desktop, below a row on phones.
                        label: 'Add a colour to the right',
                        phoneLabel: 'Add a colour below',
                        icon: <Icon d="M12 5v14M5 12h14" />,
                        onSelect: () => void addColour(i + 1),
                        disabled: full || busy,
                      },
                      {
                        label: 'Remove',
                        icon: <Icon d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
                        onSelect: () => removeColour(i),
                        disabled: slots.length <= MIN_PALETTE_SIZE,
                      },
                      {
                        // On desktop this has its own button beside the name.
                        label: nearest[s.id] ? 'Stop comparing' : 'Compare with nearest paints',
                        icon: <Icon d="M5 4h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 10h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1zM5 16h14a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1z" />,
                        onSelect: () => void toggleNearest(s.id),
                        phoneOnly: true,
                      },
                    ]}
                  />
                </div>
                {/* Comparing: step through the nearest paints shown in this colour's place (phones), or
                    the loading and empty messages (desktop, where the paints are stacked above). */}
                {near && !stacked && (
                  <NearestControls
                    state={near}
                    at={at}
                    name={s.name}
                    hex={shown.hex}
                    onMove={(step) => list && setPreviewAt((p) => ({ ...p, [s.id]: (at + step + list.length) % list.length }))}
                    onUse={() => preview && swapIn(i, preview)}
                    onClose={() => void toggleNearest(s.id)}
                  />
                )}
                <div className="order-1 flex min-w-0 flex-1 items-start gap-1 md:order-none md:mt-2 md:flex-none md:text-lg">
                  <Link
                    href={`/paints/${shown.id}`}
                    draggable={false}
                    className="block min-w-0 flex-1 rounded focus-visible:outline-2 focus-visible:outline-current"
                  >
                    <span className="flex items-center gap-1.5 font-semibold">
                      <span className="line-clamp-2">{shown.name}</span>
                      <span className="[&_*]:!text-current">
                        <PaintSymbols type={shown.type} finish={shown.finish} size="size-3.5" />
                      </span>
                    </span>
                    <span className="block truncate text-sm" style={{ opacity: legibleOpacity(shown.hex, 0.8) }}>
                      {[shown.brandName, shown.code].filter(Boolean).join(' · ')}
                    </span>
                    <span className="block text-xs" style={{ opacity: legibleOpacity(shown.hex, 0.7) }}>
                      {preview ? `Difference ${preview.distance.toFixed(1)} from ${s.name}` : s.hex}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => void toggleNearest(s.id)}
                    aria-expanded={Boolean(nearest[s.id])}
                    aria-label={`Nearest paints to ${s.name}`}
                    title="Nearest paints"
                    className={`hidden size-8 shrink-0 place-items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-current md:grid ${
                      nearest[s.id]
                        ? 'bg-black/25 opacity-100'
                        : 'bg-black/10 opacity-0 group-focus-within:opacity-70 group-hover:opacity-70 hover:!opacity-100'
                    }`}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <rect x="4" y="4" width="16" height="4" rx="1" />
                      <rect x="4" y="10" width="16" height="4" rx="1" />
                      <rect x="4" y="16" width="16" height="4" rx="1" />
                    </svg>
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <PaintSearchDialog open={searching} onClose={() => setSearching(false)} onPick={addFound} exclude={slots.map((s) => s.id)} />
    </div>
  )
}

type NearestState = 'loading' | 'error' | NearestPaint[]

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const next = { ...record }
  delete next[key]
  return next
}

/**
 * Controls for comparing a colour with its nearest paints. The paint being compared fills the
 * colour itself (same size as the original), so it sits next to the same neighbours. Step with
 * the arrows, keep it with the tick, or go back to the original with the cross.
 */
function NearestControls({
  state,
  at,
  name,
  hex,
  onMove,
  onUse,
  onClose,
}: {
  state: NearestState
  at: number
  name: string
  /** The colour it sits on, for legible text. */
  hex: string
  onMove: (step: 1 | -1) => void
  onUse: () => void
  onClose: () => void
}) {
  const round =
    'grid size-9 shrink-0 place-items-center rounded-full bg-black/15 transition hover:bg-black/25 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-current'
  const many = Array.isArray(state) && state.length > 1
  return (
    <div
      role="group"
      aria-label={`Comparing ${name} with its nearest paints`}
      aria-busy={state === 'loading'}
      className="order-5 flex basis-full flex-row flex-wrap items-center justify-center gap-2 md:order-none md:my-3 md:flex-col"
    >
      {state === 'loading' ? (
        <p className="text-xs" style={{ opacity: legibleOpacity(hex, 0.8) }}>Finding the nearest paints…</p>
      ) : state === 'error' || state.length === 0 ? (
        <>
          <p className="text-xs" style={{ opacity: legibleOpacity(hex, 0.8) }}>{state === 'error' ? 'The nearest paints could not be loaded.' : 'No close paints.'}</p>
          <button type="button" onClick={onClose} aria-label={`Back to ${name}`} title="Close" className={round}>
            <Icon d="M6 6l12 12M18 6 6 18" />
          </button>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onMove(-1)} disabled={!many} aria-label="Previous nearest paint" title="Previous" className={round}>
              <Icon d="m15 6-6 6 6 6" />
            </button>
            <span className="min-w-12 text-center text-xs font-semibold" aria-live="polite">
              {at + 1} of {state.length}
            </span>
            <button type="button" onClick={() => onMove(1)} disabled={!many} aria-label="Next nearest paint" title="Next" className={round}>
              <Icon d="m9 6 6 6-6 6" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onUse} aria-label="Use this paint" title="Use this paint" className={round}>
              <Icon d="m5 12 5 5 9-10" />
            </button>
            <button type="button" onClick={onClose} aria-label={`Back to ${name}`} title={`Back to ${name}`} className={round}>
              <Icon d="M6 6l12 12M18 6 6 18" />
            </button>
          </div>
        </>
      )}
    </div>
  )
}
/**
 * Desktop: the nearest paints stacked above the original colour (which stays at the bottom of its column), in their own colours, closest
 * first. The tick puts one in the original's place.
 */
function NearestStack({ paints, name, onUse }: { paints: NearestPaint[]; name: string; onUse: (p: NearestPaint) => void }) {
  return (
    <ul aria-label={`Nearest paints to ${name}`} className="-mx-6 mb-4 flex flex-1 flex-col">
      {paints.map((p) => (
        <li
          key={p.id}
          className="group/near flex min-h-14 flex-1 items-center gap-2 px-6 py-2"
          style={{ backgroundColor: p.hex, color: textColourOn(p.hex) }}
        >
          <Link href={`/paints/${p.id}`} draggable={false} className="block min-w-0 flex-1 rounded focus-visible:outline-2 focus-visible:outline-current">
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <span className="truncate">{p.name}</span>
              <span className="[&_*]:!text-current">
                <PaintSymbols type={p.type} finish={p.finish} size="size-3" />
              </span>
            </span>
            <span className="block truncate text-xs" style={{ opacity: legibleOpacity(p.hex, 0.8) }}>{[p.brandName, p.code].filter(Boolean).join(' · ')}</span>
            <span className="block text-xs" style={{ opacity: legibleOpacity(p.hex, 0.7) }}>Difference {p.distance.toFixed(1)}</span>
          </Link>
          <button
            type="button"
            onClick={() => onUse(p)}
            aria-label={`Use ${p.name} instead of ${name}`}
            title="Use this paint"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-black/15 opacity-0 transition group-hover/near:opacity-100 hover:bg-black/25 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-current"
          >
            <Icon d="m5 12 5 5 9-10" />
          </button>
        </li>
      ))}
    </ul>
  )
}
