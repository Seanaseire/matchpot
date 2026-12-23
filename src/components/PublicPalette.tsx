'use client'

import Link from 'next/link'
import { useState } from 'react'

import { ColourOwnership } from '@/components/CollectionCheck'
import { IconLink, WandIcon } from '@/components/IconButton'
import { Modal } from '@/components/Modal'
import { PaintSymbols } from '@/components/PaintSymbols'
import { legibleOpacity, textColourOn } from '@/lib/colour/contrast'
import { HARMONIES, type HarmonyId } from '@/lib/colour/harmony'
import { MIN_PALETTE_SIZE } from '@/lib/colour/palette'
import { paletteHref } from '@/lib/palette-url'
import type { SavedPalette } from '@/server/queries/projects'

const isHarmony = (h: string | null): h is HarmonyId => HARMONIES.some((x) => x.id === h)

/** A palette on a public project page: read only. Notes open in a dialog, to read. */
export function PublicPalette({ palette }: { palette: SavedPalette }) {
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const ids = palette.colours.map((c) => c.id)
  const harmony = isHarmony(palette.harmony) ? palette.harmony : undefined
  const open = noteFor ? palette.colours.find((c) => c.id === noteFor) : undefined

  return (
    <article aria-label={palette.name} className="border-b border-neutral-200 pb-8 dark:border-neutral-800">
      <div className="flex items-start gap-3 px-1">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">{palette.name}</h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {palette.colours.length} {palette.colours.length === 1 ? 'colour' : 'colours'}
            {harmony && ` · ${HARMONIES.find((h) => h.id === harmony)?.name}`}
          </p>
        </div>
        {ids.length >= MIN_PALETTE_SIZE && <IconLink label="Open in generator" icon={<WandIcon />} href={paletteHref({ paints: ids })} />}
      </div>
      <ol className="mt-3 flex flex-col overflow-hidden rounded-2xl md:min-h-44 md:flex-row">
        {palette.colours.map((c) => (
          <li
            key={c.id}
            className="flex min-h-16 min-w-0 items-center gap-2 p-3 md:flex-1 md:basis-0 md:flex-col md:items-stretch md:justify-between"
            style={{ backgroundColor: c.hex, color: textColourOn(c.hex) }}
          >
            <div className="flex min-w-0 flex-1 items-start gap-2 md:flex-none">
              <div className="min-w-0 flex-1">
                <Link href={`/paints/${c.id}`} className="block rounded focus-visible:outline-2 focus-visible:outline-current">
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className="line-clamp-2">{c.name}</span>
                    <span className="[&_*]:!text-current">
                      <PaintSymbols type={c.type} finish={c.finish} size="size-3.5" />
                    </span>
                  </span>
                  <span className="block truncate text-xs" style={{ opacity: legibleOpacity(c.hex, 0.8) }}>{[c.brandName, c.code].filter(Boolean).join(' · ')}</span>
                </Link>
                <ColourOwnership paintId={c.id} background={c.hex} />
              </div>
              {palette.notes[c.id] && (
                <button
                  type="button"
                  onClick={() => setNoteFor(c.id)}
                  aria-label={`Read the note on ${c.name}`}
                  title="Read the note"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-black/30 transition focus-visible:outline-2 focus-visible:outline-current"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 4h14v12l-4 4H5z" />
                    <path d="M9 9h6M9 13h4" />
                  </svg>
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      <Modal open={open !== undefined} onClose={() => setNoteFor(null)} title={`Note on ${open?.name ?? ''}`}>
        <p className="rounded-2xl bg-neutral-50 p-4 text-sm break-words whitespace-pre-wrap dark:bg-neutral-800/60">
          {open ? palette.notes[open.id] : ''}
        </p>
      </Modal>
    </article>
  )
}
