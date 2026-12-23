'use client'

import { useState, useTransition } from 'react'

import { TEXT_BUTTON } from '@/components/button-styles'
import { withdrawSubmission } from '@/server/actions/submissions'

/**
 * Withdraws a pending submission, after a confirm.
 *
 * The error is shown rather than discarded. The likely one is real: a moderator reviewing the
 * submission between the page loading and the button being pressed, in which case withdrawing it
 * is no longer possible and the row the reader is looking at is already out of date.
 */
export function WithdrawSubmission({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function withdraw() {
    if (!window.confirm(`Withdraw ${name}?`)) return
    setError(null)
    startTransition(async () => {
      const result = await withdrawSubmission({ id })
      if (!result.ok) setError(result.error)
    })
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" disabled={pending} onClick={withdraw} className={TEXT_BUTTON}>
        Withdraw
      </button>
      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
