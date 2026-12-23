'use client'

import { useActionState, useId, useState } from 'react'

import { BUTTON, ERROR, FIELD, LABEL } from '@/components/button-styles'
import { Modal } from '@/components/Modal'
import { deleteAccount } from '@/server/actions/user'

const DANGER_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-full bg-red-700 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 dark:bg-red-600 dark:hover:bg-red-500'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * "Delete account" on the settings page. Opens a dialog that says exactly what goes, and asks
 * for the username to be typed before the button works.
 */
export function DeleteAccount({
  username,
  counts,
}: {
  username: string
  counts: { projects: number; palettes: number; collection: number }
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={DANGER_BUTTON}>
        Delete account
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Delete your account?">
        {open && <Confirm username={username} counts={counts} onCancel={() => setOpen(false)} />}
      </Modal>
    </>
  )
}

function Confirm({
  username,
  counts,
  onCancel,
}: {
  username: string
  counts: { projects: number; palettes: number; collection: number }
  onCancel: () => void
}) {
  const id = useId()
  const [typed, setTyped] = useState('')
  const [state, action, pending] = useActionState(deleteAccount, null)
  const matches = typed.trim().toLowerCase() === username

  return (
    <form action={action} className="space-y-4">
      <div className="text-sm text-neutral-700 dark:text-neutral-300">
        <p>This deletes your account and everything in it, straight away. It cannot be undone.</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5">
          <li>{plural(counts.projects, 'project', 'projects')}, with {plural(counts.palettes, 'palette', 'palettes')} and their notes</li>
          <li>{plural(counts.collection, 'paint', 'paints')} in your collection</li>
          <li>Your username, {username}, which someone else could then take</li>
        </ul>
      </div>
      <div>
        <label htmlFor={id} className={LABEL}>
          Type <span className="font-semibold">{username}</span> to confirm
        </label>
        <input
          id={id}
          name="confirm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          className={`${FIELD} mt-1`}
        />
      </div>
      {state && !state.ok && (
        <p role="alert" className={ERROR}>
          {state.error}
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className={BUTTON}>
          Cancel
        </button>
        <button type="submit" disabled={!matches || pending} aria-busy={pending} className={DANGER_BUTTON}>
          {pending ? 'Deleting…' : 'Delete my account'}
        </button>
      </div>
    </form>
  )
}
