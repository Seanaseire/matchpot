'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'

import { ColourNoteDialog } from '@/components/ColourNoteDialog'
import { ColourOwnership } from '@/components/CollectionCheck'
import { CheckIcon, IconButton, IconLink, PencilIcon, PlusIcon, SlidersIcon, TrashIcon, WandIcon } from '@/components/IconButton'
import { NameDialog } from '@/components/NameDialog'
import { PaintSearchDialog } from '@/components/PaintSearchDialog'
import { PaintSymbols } from '@/components/PaintSymbols'
import { legibleOpacity, textColourOn } from '@/lib/colour/contrast'
import { HARMONIES, type HarmonyId } from '@/lib/colour/harmony'
import { MIN_PALETTE_SIZE } from '@/lib/colour/palette'
import { withNote } from '@/lib/palette-notes'
import { paletteHref } from '@/lib/palette-url'
import { SAVED_MAX, SAVED_MIN } from '@/lib/validations/palette'
import { deletePalette, renamePalette, setColourNote, setPalettePaints } from '@/server/actions/palettes'
import type { SavedPalette } from '@/server/queries/projects'

const isHarmony = (h: string | null): h is HarmonyId => HARMONIES.some((x) => x.id === h)

/**
 * A saved palette on its project's page: the colours as columns (rows on phones), with rename,
 * delete and open in the generator. "Edit colours" shows buttons on each colour to move or
 * remove it. Changes show at once and are saved in the background; a failed save puts the
 * colours back and says why.
 */
export function SavedPaletteCard({ palette }: { palette: SavedPalette }) {
  const [colours, setColours] = useState(palette.colours)
  const [editing, setEditing] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const [notes, setNotes] = useState(palette.notes)
  // The colour whose note is open.
  const [noteFor, setNoteFor] = useState<string | null>(null)

  // The server copy wins when it changes (after a save elsewhere, or a refresh).
  const [seen, setSeen] = useState(palette)
  if (seen !== palette) {
    setSeen(palette)
    setColours(palette.colours)
    setNotes(palette.notes)
  }

  function save(next: typeof colours) {
    const before = colours
    setColours(next)
    setError(null)
    startTransition(async () => {
      const result = await setPalettePaints({ id: palette.id, paintIds: next.map((c) => c.id) })
      if (!result.ok) {
        setColours(before)
        setError(result.error)
      }
    })
  }

  // The move buttons are disabled at the ends, so `to` is in range.
  function move(from: number, to: number) {
    const next = [...colours]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved!)
    save(next)
  }

  function remove() {
    if (!window.confirm(`Delete ${palette.name}? This cannot be undone.`)) return
    startTransition(async () => {
      const result = await deletePalette({ id: palette.id })
      if (!result.ok) setError(result.error)
    })
  }

  const ids = colours.map((c) => c.id)
  const harmony = isHarmony(palette.harmony) ? palette.harmony : undefined
  const generatorHref =
    ids.length >= MIN_PALETTE_SIZE
      ? paletteHref({ paints: ids, harmony, saved: palette.id })
      : ids[0]
        ? paletteHref({ from: ids[0], harmony: harmony ?? 'any' })
        : '/palette'
  const harmonyName = HARMONIES.find((h) => h.id === harmony)?.name

  return (
    <article aria-label={palette.name} className="border-b border-neutral-200 pb-8 dark:border-neutral-800">
      <div className="flex items-start gap-3 px-1">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-0.5">
            <h2 className="truncate text-lg font-semibold">{palette.name}</h2>
            <IconButton label="Rename palette" icon={<PencilIcon />} size="sm" onClick={() => setRenaming(true)} />
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {colours.length} {colours.length === 1 ? 'colour' : 'colours'}
            {harmonyName && ` · ${harmonyName}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {editing && (
            <IconButton
              label={colours.length >= SAVED_MAX ? `A palette holds at most ${SAVED_MAX} colours` : 'Add a paint'}
              icon={<PlusIcon />}
              onClick={() => setSearching(true)}
              disabled={colours.length >= SAVED_MAX}
            />
          )}
          <IconButton
            label="Edit colours"
            icon={editing ? <CheckIcon /> : <SlidersIcon />}
            tone={editing ? 'on' : 'plain'}
            aria-pressed={editing}
            onClick={() => setEditing((e) => !e)}
          />
          <IconLink label="Open in generator" icon={<WandIcon />} href={generatorHref} />
          <IconButton label="Delete palette" icon={<TrashIcon />} tone="danger" onClick={remove} disabled={pending} />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2 px-1 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {palette.missing > 0 && (
        <p className="mt-2 px-1 text-sm text-neutral-600 dark:text-neutral-400">
          {palette.missing === 1 ? 'One paint is' : `${palette.missing} paints are`} no longer in the catalogue and{' '}
          {palette.missing === 1 ? 'is' : 'are'} not shown.
        </p>
      )}

      {colours.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
          No colours left.
        </p>
      ) : (
        <ol className="mt-3 flex flex-col overflow-hidden rounded-2xl md:min-h-44 md:flex-row">
          {colours.map((c, i) => (
            <li
              key={c.id}
              className="flex min-h-16 min-w-0 items-center gap-2 p-3 md:flex-1 md:basis-0 md:flex-col md:items-stretch md:justify-between"
              style={{ backgroundColor: c.hex, color: textColourOn(c.hex) }}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2 md:flex-none">
              <div className="min-w-0 flex-1">
              <Link
                href={`/paints/${c.id}`}
                className="block rounded focus-visible:outline-2 focus-visible:outline-current"
              >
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
              <ColourButton
                label={notes[c.id] ? `Read the note on ${c.name}` : `Add a note to ${c.name}`}
                onClick={() => setNoteFor(c.id)}
                disabled={false}
                active={Boolean(notes[c.id])}
              >
                <path d="M5 4h14v12l-4 4H5z" />
                <path d="M9 9h6M9 13h4" />
              </ColourButton>
              </div>
              {editing && (
                <div className="flex shrink-0 gap-1">
                  <ColourButton label={`Move ${c.name} earlier`} onClick={() => move(i, i - 1)} disabled={i === 0}>
                    <path d="m15 6-6 6 6 6" className="max-md:hidden" />
                    <path d="m6 15 6-6 6 6" className="md:hidden" />
                  </ColourButton>
                  <ColourButton label={`Move ${c.name} later`} onClick={() => move(i, i + 1)} disabled={i === colours.length - 1}>
                    <path d="m9 6 6 6-6 6" className="max-md:hidden" />
                    <path d="m6 9 6 6 6-6" className="md:hidden" />
                  </ColourButton>
                  <ColourButton label={`Remove ${c.name}`} onClick={() => save(colours.filter((_, j) => j !== i))} disabled={colours.length <= SAVED_MIN}>
                    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                  </ColourButton>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {(() => {
        const c = colours.find((x) => x.id === noteFor)
        return (
          <ColourNoteDialog
            open={c !== undefined}
            onClose={() => setNoteFor(null)}
            colour={{ name: c?.name ?? '', detail: c ? [c.brandName, c.code].filter(Boolean).join(' · ') : '', hex: c?.hex ?? '#000000' }}
            note={(c && notes[c.id]) ?? ''}
            // The dialog is only open, and so only saves, for a colour.
            onSave={async (text) => {
              const result = await setColourNote({ paletteId: palette.id, paintId: c!.id, note: text })
              if (!result.ok) return result.error
              setNotes((n) => withNote(n, c!.id, text.trim()))
              return null
            }}
          />
        )
      })()}
      <PaintSearchDialog
        open={searching}
        onClose={() => setSearching(false)}
        exclude={ids}
        onPick={(p) => {
          setSearching(false)
          save([...colours, { id: p.id, name: p.name, brandName: p.brand, code: p.code, hex: p.hex, type: p.type, finish: p.finish }])
        }}
      />
      <NameDialog
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Rename palette"
        label="Palette name"
        initial={palette.name}
        submitLabel="Rename"
        onSubmit={async (name) => {
          const result = await renamePalette({ id: palette.id, name })
          return result.ok ? null : result.error
        }}
      />
    </article>
  )
}

/** A round icon button on a colour, in the style of the generator's lock. */
function ColourButton({
  label,
  onClick,
  disabled,
  active = false,
  children,
}: {
  label: string
  onClick: () => void
  disabled: boolean
  /** Shown filled in, for example a colour that has a note. */
  active?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid size-9 shrink-0 place-items-center rounded-full transition hover:opacity-100 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-current ${active ? 'bg-black/30 opacity-100' : 'bg-black/10 opacity-80'}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </button>
  )
}
