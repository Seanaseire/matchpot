'use client'

import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { NAME_MAX } from '@/lib/validations/palette'

/**
 * A dialog with one name field, for naming a new project and renaming. `onSubmit` returns an
 * error message to show, or null when done (the dialog then closes).
 */
export function NameDialog({
  open,
  onClose,
  title,
  label,
  initial,
  submitLabel,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  title: string
  label: string
  initial: string
  submitLabel: string
  onSubmit: (name: string) => Promise<string | null>
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {/* Keyed on open, so the field starts from `initial` each time. */}
      {open && <NameForm key={String(open)} label={label} initial={initial} submitLabel={submitLabel} onSubmit={onSubmit} onClose={onClose} />}
    </Modal>
  )
}

function NameForm({
  label,
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  label: string
  initial: string
  submitLabel: string
  onSubmit: (name: string) => Promise<string | null>
  onClose: () => void
}) {
  const id = useId()
  const [name, setName] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const message = await onSubmit(name)
          if (message) setError(message)
          else onClose()
        })
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX}
          required
          autoFocus
          className={`${FIELD} mt-1`}
        />
      </div>
      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className={BUTTON}>
          Cancel
        </button>
        <button type="submit" disabled={pending} aria-busy={pending} className={PRIMARY}>
          {pending ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
