'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY, QUIET, TEXT_BUTTON } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { initialProjectChoice, ProjectField, toDestination } from '@/components/ProjectField'
import { SwatchStrip } from '@/components/SwatchStrip'
import { NAME_MAX } from '@/lib/validations/palette'
import { savePalette, updatePalette } from '@/server/actions/palettes'

/** A saved palette the generator was opened from. Save overwrites it. */
export interface EditingPalette {
  id: string
  name: string
  projectName: string
}

export type Saver =
  | { kind: 'guest' }
  | { kind: 'incomplete' }
  | {
      kind: 'account'
      projects: Array<{ id: string; name: string }>
      editing: EditingPalette | null
      /** The project Save chooses first, when opened from a project page. */
      projectId?: string | null
    }

/**
 * "Save" on the generator. Opens a dialog to name the palette and choose a project. When the
 * generator was opened from a saved palette, it saves over that one, with "Save as new" to
 * keep both. Without an account it links to log in (or to /welcome to finish signing up).
 */
export function SavePaletteButton({
  saver,
  paintIds,
  hexes,
  harmony,
  defaultName,
  look = 'button',
}: {
  saver: Saver
  /** "button": a bordered button. "text": icon and text with no box (desktop toolbar, design C). */
  look?: 'button' | 'text'
  paintIds: string[]
  hexes: string[]
  harmony: string | null
  defaultName: string
}) {
  if (saver.kind !== 'account') {
    return (
      <Link
        href={saver.kind === 'guest' ? '/login' : '/welcome'}
        title={saver.kind === 'guest' ? 'Log in to save palettes' : 'Choose a username to save palettes'}
        className={look === 'text' ? TEXT_BUTTON : BUTTON}
      >
        <SaveIcon />
        <span className={look === 'text' ? 'max-sm:sr-only' : 'sr-only sm:not-sr-only'}>Save</span>
      </Link>
    )
  }
  return (
    <SaveDialog
      projects={saver.projects}
      editing={saver.editing}
      preferredProject={saver.projectId ?? null}
      paintIds={paintIds}
      hexes={hexes}
      harmony={harmony}
      defaultName={defaultName}
      look={look}
    />
  )
}

function SaveDialog({
  projects,
  editing,
  preferredProject,
  paintIds,
  hexes,
  harmony,
  defaultName,
  look,
}: {
  look: 'button' | 'text'
  projects: Array<{ id: string; name: string }>
  editing: EditingPalette | null
  preferredProject: string | null
  paintIds: string[]
  hexes: string[]
  harmony: string | null
  defaultName: string
}) {
  const nameId = useId()
  const router = useRouter()
  // The palette Save overwrites. After "Save as new", later saves go to the new copy.
  const [target, setTarget] = useState(editing)
  const [open, setOpen] = useState(false)
  const [asNew, setAsNew] = useState(false)
  const [name, setName] = useState(defaultName)
  const [project, setProject] = useState(() => initialProjectChoice(projects, preferredProject))
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<{ projectId: string; projectName: string } | null>(null)
  const [pending, startTransition] = useTransition()
  const overwrite = target !== null && !asNew

  function show() {
    setAsNew(false)
    setName(target?.name ?? defaultName)
    setProject((p) => (projects.some((x) => x.id === p.projectId) ? p : initialProjectChoice(projects, preferredProject)))
    setError(null)
    setSaved(null)
    setOpen(true)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(async () => {
      const result = overwrite
        ? await updatePalette({ id: target.id, name, paintIds, harmony })
        : await savePalette({ name, paintIds, harmony, to: toDestination(project) })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setTarget({ id: result.data.paletteId, name: name.trim(), projectName: result.data.projectName })
      setSaved(result.data)
      // A new project should be in the list next time.
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        disabled={paintIds.length === 0}
        title={target ? `Save over ${target.name}` : 'Save this palette to a project'}
        className={look === 'text' ? TEXT_BUTTON : BUTTON}
      >
        <SaveIcon />
        <span className={look === 'text' ? 'max-sm:sr-only' : 'sr-only sm:not-sr-only'}>Save</span>
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={saved ? 'Palette saved' : 'Save palette'}>
        {saved ? (
          <div>
            <p className="text-sm text-neutral-700 dark:text-neutral-300">
              Saved to <span className="font-semibold">{saved.projectName}</span>. Only you can see it.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className={BUTTON}>
                Keep going
              </button>
              <Link href={`/projects/${saved.projectId}`} className={PRIMARY}>
                Open project
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <SwatchStrip hexes={hexes} />
            {overwrite && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Saves over <span className="font-semibold text-neutral-900 dark:text-neutral-100">{target.name}</span> in{' '}
                {target.projectName}.
              </p>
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
            {!overwrite && <ProjectField projects={projects} value={project} onChange={setProject} />}
            {error && (
              <p role="alert" className={ERROR}>
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {target &&
                (overwrite ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAsNew(true)
                      setName(`${target.name} copy`)
                    }}
                    className={`${QUIET} mr-auto`}
                  >
                    Save as new
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAsNew(false)
                      setName(target.name)
                    }}
                    className={`${QUIET} mr-auto max-w-56`}
                  >
                    <span className="truncate">Save over {target.name}</span>
                  </button>
                ))}
              <button type="button" onClick={() => setOpen(false)} className={BUTTON}>
                Cancel
              </button>
              <button type="submit" disabled={pending} aria-busy={pending} className={PRIMARY}>
                {pending ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  )
}

export function SaveIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
    </svg>
  )
}
