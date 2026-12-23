'use client'

import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, PRIMARY, TEXT_BUTTON } from '@/components/button-styles'
import { IconButton, PencilIcon } from '@/components/IconButton'
import { DESCRIPTION_MAX } from '@/lib/validations/palette'
import { setProjectDescription } from '@/server/actions/palettes'

/**
 * The project's description on its page, for the owner: the text with a pencil to edit it, or
 * "Add a description" when there is none. Edited in place; saving it empty removes it.
 */
export function ProjectDescription({ id, initial }: { id: string; initial: string | null }) {
  const fieldId = useId()
  const [text, setText] = useState(initial ?? '')
  const [draft, setDraft] = useState(initial ?? '')
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function save() {
    setError(null)
    startTransition(async () => {
      const r = await setProjectDescription({ id, description: draft })
      if (r.ok) {
        setText(draft.trim())
        setEditing(false)
      } else setError(r.error)
    })
  }

  if (editing) {
    return (
      <div className="mt-4 max-w-2xl">
        <label htmlFor={fieldId} className="sr-only">
          Project description
        </label>
        <textarea
          id={fieldId}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false)
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save()
          }}
          maxLength={DESCRIPTION_MAX}
          rows={5}
          autoFocus
          placeholder="What is this project? The army or kit, the scheme you are going for, anything that helps."
          className={`${FIELD} resize-y`}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="mr-auto text-xs text-neutral-500 tabular-nums">
            {draft.length} / {DESCRIPTION_MAX}
          </span>
          <button type="button" onClick={() => { setDraft(text); setEditing(false); setError(null) }} className={BUTTON}>
            Cancel
          </button>
          <button type="button" onClick={save} disabled={pending} aria-busy={pending} className={PRIMARY}>
            {pending ? 'Saving\u2026' : 'Save'}
          </button>
        </div>
        {error && (
          <p role="alert" className={`${ERROR} mt-2`}>
            {error}
          </p>
        )}
      </div>
    )
  }

  if (!text) {
    return (
      <button type="button" onClick={() => { setDraft(''); setEditing(true) }} className={`${TEXT_BUTTON} mt-3 -ml-2`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add a description
      </button>
    )
  }

  return (
    <div className="mt-4 flex max-w-2xl items-start gap-2">
      <p className="min-w-0 flex-1 text-[15px] leading-relaxed break-words whitespace-pre-line text-neutral-700 dark:text-neutral-300">{text}</p>
      <IconButton label="Edit the description" icon={<PencilIcon />} size="sm" onClick={() => { setDraft(text); setEditing(true) }} className="-mt-1" />
    </div>
  )
}
