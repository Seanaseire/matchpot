'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import { textColourOn } from '@/lib/colour/contrast'
import { arrangeGradient } from '@/lib/gradient'

export interface GridPaint {
  id: string
  name: string
  brandName: string
  hex: string
}

// Both layers use the same layout, so each name sits exactly on its tile. The sizes must match
// TILE below, which is how the grid works out how many tiles fit.
const GRID =
  'absolute inset-0 grid auto-rows-[3rem] grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] sm:auto-rows-[3.5rem] sm:grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] md:auto-rows-[5rem] md:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))]'

// Tile size in rem: [min width, row height], at Tailwind's sm (40rem) and md (48rem) breakpoints.
// Phones show no names, so their tiles can be small and the gradient shows more colours.
const TILE = { base: [4, 3], sm: [5, 3.5], md: [7, 5] } as const
const SM_BREAKPOINT_REM = 40
const MD_BREAKPOINT_REM = 48

/**
 * Columns and rows that fill the box, as "colsxrows". Read from the grid as CSS laid it out
 * (its column tracks and row height), so the count always matches the CSS. Working it out from
 * window.innerWidth instead went wrong in Brave on Android, which can report a wider window
 * than the CSS breakpoints use: the tiles were then sized for the wrong breakpoint and the grid
 * came up rows short.
 */
function gridSizeFor(box: HTMLElement, grid: HTMLElement): string {
  const style = getComputedStyle(grid)
  const cols = style.gridTemplateColumns.split(' ').filter(Boolean).length
  const rowH = parseFloat(style.gridAutoRows)
  if (cols > 0 && rowH > 0) return `${cols}x${Math.max(1, Math.ceil(box.clientHeight / rowH))}`
  // Fallback, if the browser does not report the tracks.
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const w = window.innerWidth
  const [tileW, tileH] = w >= MD_BREAKPOINT_REM * rem ? TILE.md : w >= SM_BREAKPOINT_REM * rem ? TILE.sm : TILE.base
  return `${Math.max(1, Math.floor(box.clientWidth / (tileW * rem)))}x${Math.max(1, Math.ceil(box.clientHeight / (tileH * rem)))}`
}
/**
 * Paint tiles arranged as a colour gradient, filling their box (under the search on phones, the
 * right of the home page on desktop). The server picks the random pool of paints and the seed;
 * the browser measures the box and arranges them, so the gradient always spans it. Tiles fade in once arranged.
 *
 * Three layers:
 * - Colours. They are the click targets.
 * - A very light backdrop blur over the colours, only enough to take the hard edge off. A
 *   backdrop blur, unlike a filter on the colours, does not fade out at the screen edges.
 * - Names (desktop only), not blurred, mostly the tile colour, so they blend in and are only
 *   just readable.
 *
 * The tiles are kept out of the tab order and hidden from screen readers: hundreds of tab
 * stops would bury the search box, and every paint here can also be reached through search.
 */
export function PaintGrid({ pool, seed }: { pool: GridPaint[]; seed: number }) {
  // The grid fills its box (under the search on phones, the right of the page on desktop), so it
  // measures the box rather than the window. Null until measured, so the server renders no tiles.
  const box = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<string | null>(null)
  useEffect(() => {
    // Effects run once both are on the page.
    const el = box.current!
    const tiles = grid.current!
    const update = () => setSize(gridSizeFor(el, tiles))
    // The box can keep its size while a breakpoint changes the tiles, so watch both.
    const observer = new ResizeObserver(update)
    observer.observe(el)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  // The tile under the pointer. Its colour and its name are in different layers, so both are
  // enlarged together from here.
  const [hovered, setHovered] = useState<string | null>(null)

  const tiles = useMemo(() => {
    if (!size) return []
    const [cols, rows] = size.split('x').map(Number) as [number, number]
    return arrangeGradient(pool, cols, rows, seed)
  }, [pool, seed, size])

  return (
    // data-decorative: the names are meant to be only just readable (see above), so the end-to-end
    // accessibility check leaves the grid out. WCAG exempts decorative text.
    <div ref={box} aria-hidden="true" data-decorative="paint-grid" className="absolute inset-0 overflow-hidden">
      <div ref={grid} className={`${GRID} ${tiles.length ? 'animate-[fade-in_400ms_ease-out]' : ''}`}>
        {tiles.map((p) => (
          <Link
            key={p.id}
            href={`/paints/${p.id}`}
            prefetch={false}
            tabIndex={-1}
            title={`${p.name}, ${p.brandName}`}
            onMouseEnter={() => setHovered(p.id)}
            // Browsers fire mouseleave on the old tile before mouseenter on the next.
            onMouseLeave={() => setHovered(null)}
            className={`relative transition-[transform,box-shadow] duration-200 ease-out ${
              hovered === p.id ? 'z-10 scale-110 shadow-[0_12px_30px_-6px_rgba(0,0,0,0.5)]' : ''
            }`}
            style={{ backgroundColor: p.hex }}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 backdrop-blur-[0.5px]" />
      {/* Names: desktop only. Phone tiles are too small for them. */}
      <div className={`${GRID} pointer-events-none max-md:hidden ${tiles.length ? 'animate-[fade-in_400ms_ease-out]' : ''}`}>
        {tiles.map((p) => (
          <span
            key={p.id}
            className={`relative flex items-end p-3 text-[11px] leading-tight font-medium transition-transform duration-200 ease-out ${
              hovered === p.id ? 'z-10 scale-110' : ''
            }`}
            // Mostly the tile's own colour, with a little black or white mixed in.
            style={{ color: `color-mix(in oklab, ${p.hex} 80%, ${textColourOn(p.hex)})` }}
          >
            <span className="line-clamp-2">{p.name}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
