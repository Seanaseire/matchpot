'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { initialProjectChoice, ProjectField, toDestination } from '@/components/ProjectField'
import { SwatchStrip } from '@/components/SwatchStrip'
import { NAME_MAX, SAVED_MAX } from '@/lib/validations/palette'
import { addPaintToPalette } from '@/server/actions/palettes'
import type { PickerProject } from '@/server/queries/projects'

export type Adder = { kind: 'guest' } | { kind: 'incomplete' } | { kind: 'account'; projects: PickerProject[] }

/**
 * "Add to palette" on a paint page: add the paint to a saved palette, or start a new palette
 * with it. Without an account it links to log in.
 */
/** The paint, and the colour a new palette pairs it with. */
export interface AddPaint {
  id: string
  name: string
  hex: string
  complement: { name: string; hex: string } | null
}

/** `className` replaces the button style, for example with ON_COLOUR. */
export function AddToPaletteButton({ adder, paint, className = BUTTON }: { adder: Adder; paint: AddPaint; className?: string }) {
  if (adder.kind !== 'account') {
    return (
      <Link
        href={adder.kind === 'guest' ? '/login' : '/welcome'}
        title={adder.kind === 'guest' ? 'Log in to save palettes' : 'Choose a username to save palettes'}
        className={className}
      >
        <PlusIcon />
        Add to palette
      </Link>
    )
  }
  return <AddDialog projects={adder.projects} paint={paint} className={className} />
}

function AddDialog({ projects, paint, className }: { projects: PickerProject[]; paint: AddPaint; className: string }) {
  const { id: paintId, name: paintName, complement } = paint
  const nameId = useId()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'pick' | 'new'>('pick')
  const [name, setName] = useState('')
  const [project, setProject] = useState(() => initialProjectChoice(projects))
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ projectId: string; paletteName: string } | null>(null)
  const [pending, startTransition] = useTransition()
  // Palettes added to while this page is open, so reopening shows it before the refresh lands.
  const [addedTo, setAddedTo] = useState<ReadonlySet<string>>(new Set())
  const hasPalettes = projects.some((p) => p.palettes.length > 0)

  function show() {
    setMode(hasPalettes ? 'pick' : 'new')
    setName(`${paintName} palette`)
    setProject(initialProjectChoice(projects))
    setError(null)
    setDone(null)
    setOpen(true)
  }

  function run(to: Parameters<typeof addPaintToPalette>[0]['to']) {
    setError(null)
    startTransition(async () => {
      const result = await addPaintToPalette({ paintId, to })
      if (result.ok) {
        if ('paletteId' in to) setAddedTo((s) => new Set(s).add(to.paletteId))
        setDone(result.data)
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <>
      <button type="button" onClick={show} className={className}>
        <PlusIcon />
        Add to palette
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={done ? 'Added' : `Add ${paintName} to a palette`}>
        {done ? (
          <div>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              {paintName} is in <span className="font-semibold">{done.paletteName}</span>.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className={BUTTON}>
                Done
              </button>
              <Link href={`/projects/${done.projectId}`} className={PRIMARY}>
                Open project
              </Link>
            </div>
          </div>
        ) : mode === 'pick' ? (
          <div>
            <div className="-mx-2 max-h-[55vh] space-y-4 overflow-auto px-2">
              {projects
                .filter((p) => p.palettes.length > 0)
                .map((p) => (
                  <section key={p.id}>
                    <h3 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">{p.name}</h3>
                    <ul className="mt-1.5 space-y-1">
                      {p.palettes.map((palette) => {
                        const has = palette.paintIds.includes(paintId) || addedTo.has(palette.id)
                        const full = palette.paintIds.length >= SAVED_MAX
                        return (
                          <li key={palette.id}>
                            <button
                              type="button"
                              disabled={has || full || pending}
                              onClick={() => run({ paletteId: palette.id })}
                              className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
                            >
                              <SwatchStrip hexes={palette.hexes} className="h-8 w-20 shrink-0 rounded-lg" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">{palette.name}</span>
                                <span className="block text-xs text-neutral-500">
                                  {has ? 'Already in this palette' : full ? 'Full' : `${palette.paintIds.length} of ${SAVED_MAX}`}
                                </span>
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
            </div>
            {error && (
              <p role="alert" className={`${ERROR} mt-4`}>
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setMode('new')} className={BUTTON}>
                <PlusIcon />
                New palette
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              run({ name, in: toDestination(project) })
            }}
            className="space-y-4"
          >
            {complement && (
              <div>
                <SwatchStrip hexes={[paint.hex, complement.hex]} />
                <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
                  Starts with {paintName} and its complementary colour, {complement.name}.
                </p>
              </div>
            )}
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
                autoFocus
                className={`${FIELD} mt-1`}
              />
            </div>
            <ProjectField projects={projects} value={project} onChange={setProject} />
            {error && (
              <p role="alert" className={ERROR}>
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => (hasPalettes ? setMode('pick') : setOpen(false))} className={BUTTON}>
                {hasPalettes ? 'Back' : 'Cancel'}
              </button>
              <button type="submit" disabled={pending} aria-busy={pending} className={PRIMARY}>
                {pending ? 'Adding…' : 'Make palette'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  )
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}
