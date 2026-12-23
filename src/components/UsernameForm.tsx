'use client'

import { useActionState } from 'react'

import { USERNAME_MAX, USERNAME_MIN } from '@/lib/validations/user'
import { setUsernameAction } from '@/server/actions/user'

const FIELD =
  'mt-1 w-full rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-base shadow-sm ring-1 ring-black/5 outline-none focus:border-neutral-500 focus:ring-4 focus:ring-neutral-200 dark:border-neutral-700 dark:bg-neutral-900 dark:ring-white/10 dark:focus:ring-neutral-800'

/** Choose a username. The server action checks it with the same rules and is the authority. */
export function UsernameForm() {
  const [state, formAction, pending] = useActionState(setUsernameAction, null)
  const error = state && !state.ok ? state.error : null

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <div>
        <label htmlFor="username" className="block text-sm font-medium">
          Username
        </label>
        <input
          id="username"
          name="username"
          type="text"
          required
          autoFocus
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          minLength={USERNAME_MIN}
          maxLength={USERNAME_MAX}
          aria-describedby="username-help"
          aria-invalid={error ? true : undefined}
          aria-errormessage={error ? 'username-error' : undefined}
          className={FIELD}
        />
        <p id="username-help" className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
          {USERNAME_MIN} to {USERNAME_MAX} characters: lowercase letters, numbers and underscores, starting with a
          letter. It cannot be changed yet.
        </p>
      </div>
      {error && (
        <p id="username-error" role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 disabled:opacity-60 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
      >
        {pending ? 'Saving…' : 'Continue'}
      </button>
    </form>
  )
}
