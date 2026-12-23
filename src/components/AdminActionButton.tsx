'use client'

import { useState, useTransition } from 'react'

import { TEXT_BUTTON } from '@/components/button-styles'

type Result = { ok: true } | { ok: false; error: string }

/**
 * A text button that runs an admin server action, after an optional confirm. For actions
 * that need typed confirmation (deleting an account), `prompt` asks for the value instead.
 */
export function AdminActionButton<A extends object>({
  action,
  args,
  label,
  confirm,
  prompt,
  danger = false,
}: {
  action: (args: A & { confirm?: string }) => Promise<Result>
  args: A
  label: string
  confirm?: string
  prompt?: string
  danger?: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          let typed: string | undefined
          if (prompt) {
            const answer = window.prompt(prompt)
            if (answer === null) return
            typed = answer
          } else if (confirm && !window.confirm(confirm)) return
          setError(null)
          startTransition(async () => {
            const r = await action({ ...args, ...(typed !== undefined ? { confirm: typed } : {}) })
            if (!r.ok) setError(r.error)
          })
        }}
        className={`${TEXT_BUTTON} ${danger ? 'text-red-700 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300' : ''}`}
      >
        {pending ? '…' : label}
      </button>
      {error && <span role="alert" className="text-xs text-red-700 dark:text-red-400">{error}</span>}
    </span>
  )
}
