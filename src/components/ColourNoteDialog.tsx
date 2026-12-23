'use client'

import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, PRIMARY } from '@/components/button-styles'
import { IconButton, PencilIcon, TrashIcon } from '@/components/IconButton'
import { Modal } from '@/components/Modal'
import { NOTE_MAX } from '@/lib/validations/palette'

/**
 * Reads and edits the note on one colour of a saved palette. Opens on the note when there is
 * one, with Edit and Delete; opens straight on the text box when there is none. `onSave` gets
 * the new text ("" to delete) and returns an error message, or null when saved.
 */
export function ColourNoteDialog({
  open,
  onClose,
  colour,
  note,
  onSave,
}: {
  open: boolean
  onClose: () => void
  colour: { name: string; detail: string; hex: string }
  note: string
  onSave: (note: string) => Promise<string | null>
}) {
  return (
    <Modal open={open} onClose={onClose} title={`Note on ${colour.name}`}>
      {open && <NoteBody colour={colour} note={note} onSave={onSave} onClose={onClose} />}
    </Modal>
  )
}

function NoteBody({
  colour,
  note,
  onSave,
  onClose,
}: {
  colour: { name: string; detail: string; hex: string }
  note: string
  onSave: (note: string) => Promise<string | null>
  onClose: () => void
}) {
  const textId = useId()
  const countId = useId()
  const [editing, setEditing] = useState(!note)
  const [text, setText] = useState(note)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function save(next: string) {
    setError(null)
    startTransition(async () => {
      const message = await onSave(next)
      if (message) setError(message)
      else onClose()
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="size-10 shrink-0 rounded-xl ring-1 ring-black/10 dark:ring-white/10" style={{ backgroundColor: colour.hex }} />
        <span className="min-w-0 truncate text-sm text-neutral-600 dark:text-neutral-400">{colour.detail}</span>
      </div>

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save(text)
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor={textId} className="sr-only">
              Note
            </label>
            <textarea
              id={textId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={NOTE_MAX}
              rows={5}
              autoFocus
              aria-describedby={countId}
              placeholder="For example: base coat for the cloaks, thinned 1:1"
              className={`${FIELD} resize-none`}
            />
            <p id={countId} className="mt-1 text-right text-xs text-neutral-500" aria-live="polite">
              {text.length} / {NOTE_MAX}
            </p>
          </div>
          {error && (
            <p role="alert" className={ERROR}>
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => (note ? (setEditing(false), setText(note)) : onClose())} className={BUTTON}>
              Cancel
            </button>
            <button type="submit" disabled={pending || text.trim() === note.trim()} aria-busy={pending} className={PRIMARY}>
              {pending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="rounded-2xl bg-neutral-50 p-4 text-sm break-words whitespace-pre-wrap dark:bg-neutral-800/60">{note}</p>
          {error && (
            <p role="alert" className={ERROR}>
              {error}
            </p>
          )}
          <div className="flex items-center justify-between gap-2">
            <IconButton
              label="Delete note"
              icon={<TrashIcon />}
              tone="danger"
              onClick={() => window.confirm('Delete this note?') && save('')}
              disabled={pending}
            />
            <IconButton label="Edit note" icon={<PencilIcon />} tone="primary" onClick={() => setEditing(true)} autoFocus />
          </div>
        </>
      )}
    </div>
  )
}
