'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { PRIMARY } from '@/components/button-styles'
import { IconButton, PencilIcon, PlusIcon, TrashIcon } from '@/components/IconButton'
import { NameDialog } from '@/components/NameDialog'
import { createProject, deleteProject, renameProject } from '@/server/actions/palettes'

/**
 * "New project" on /projects: a dashed card at the end of the project grid, or a button in the
 * empty state. Opens the new project once made.
 */
export function NewProjectButton({ variant = 'button' }: { variant?: 'button' | 'card' }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-full min-h-40 w-full flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-neutral-300 p-4 text-sm font-semibold text-neutral-600 transition hover:border-neutral-500 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-500 dark:hover:text-neutral-100 dark:focus-visible:outline-white"
        >
          <span className="grid size-10 place-items-center rounded-full bg-neutral-100 dark:bg-neutral-800">
            <PlusIcon />
          </span>
          New project
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className={PRIMARY}>
          <PlusIcon />
          New project
        </button>
      )}
      <NameDialog
        open={open}
        onClose={() => setOpen(false)}
        title="New project"
        label="Project name"
        initial=""
        submitLabel="Create"
        onSubmit={async (name) => {
          const result = await createProject(name)
          if (!result.ok) return result.error
          router.push(`/projects/${result.data.id}`)
          return null
        }}
      />
    </>
  )
}

/**
 * A project's title, with rename (beside the name) and delete (at the end of the row), as
 * icon buttons.
 */
export function ProjectControls({
  id,
  name,
  paletteCount,
  actions,
}: {
  id: string
  name: string
  paletteCount: number
  /** More actions, shown before delete on desktop. Phones need their own copy elsewhere. */
  actions?: React.ReactNode
}) {
  const router = useRouter()
  const [renaming, setRenaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function remove() {
    const what = paletteCount === 0 ? '' : ` and its ${paletteCount === 1 ? 'palette' : `${paletteCount} palettes`}`
    if (!window.confirm(`Delete ${name}${what}? This cannot be undone.`)) return
    startTransition(async () => {
      const result = await deleteProject({ id })
      if (result.ok) router.push('/projects')
      else setError(result.error)
    })
  }

  return (
    <div className="mt-1">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <h1 className="min-w-0 truncate text-3xl font-bold tracking-tight md:text-4xl">{name}</h1>
          <IconButton label="Rename project" icon={<PencilIcon />} size="sm" onClick={() => setRenaming(true)} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* On phones the page shows them on their own line, so the name keeps the room. */}
          {actions && <div className="flex items-center gap-1 max-md:hidden">{actions}</div>}
          <IconButton label="Delete project" icon={<TrashIcon />} tone="danger" onClick={remove} disabled={pending} />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <NameDialog
        open={renaming}
        onClose={() => setRenaming(false)}
        title="Rename project"
        label="Project name"
        initial={name}
        submitLabel="Rename"
        onSubmit={async (next) => {
          const result = await renameProject({ id, name: next })
          return result.ok ? null : result.error
        }}
      />
    </div>
  )
}