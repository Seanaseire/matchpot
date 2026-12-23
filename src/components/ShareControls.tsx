'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'

import { TEXT_BUTTON } from '@/components/button-styles'
import { setProjectVisibility } from '@/server/actions/community'

/**
 * Sharing on a project's own page: a Public switch, whether notes show, and the share link.
 * A project a moderator hid says so and cannot be made public.
 */
export function ShareControls({
  id,
  initial,
}: {
  id: string
  initial: { isPublic: boolean; showNotes: boolean; slug: string | null; hidden: boolean }
}) {
  const [state, setState] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [pending, startTransition] = useTransition()

  function update(next: { isPublic: boolean; showNotes: boolean }) {
    const before = state
    setState({ ...state, ...next })
    setError(null)
    startTransition(async () => {
      const result = await setProjectVisibility({ id, ...next })
      if (result.ok) setState((s) => ({ ...s, slug: result.data.slug }))
      else {
        setState(before)
        setError(result.error)
      }
    })
  }

  async function copyLink() {
    // The button only shows once the project has an address.
    const url = new URL(`/p/${state.slug}`, window.location.origin).href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link', url)
    }
  }

  if (state.hidden) {
    return (
      <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
        A moderator hid this project from the community, so it is private.
      </p>
    )
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={state.isPublic}
        onClick={() => update({ isPublic: !state.isPublic, showNotes: state.showNotes })}
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-full py-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white"
      >
        <span
          aria-hidden="true"
          className={`relative h-5 w-9 rounded-full transition ${state.isPublic ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'}`}
        >
          <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-all ${state.isPublic ? 'left-[1.125rem]' : 'left-0.5'}`} />
        </span>
        {state.isPublic ? 'Public: anyone with the link, and listed on Explore' : 'Private: only you can see it'}
      </button>
      {state.isPublic && (
        <>
          <label className="inline-flex cursor-pointer items-center gap-2 text-neutral-600 dark:text-neutral-400">
            <input
              type="checkbox"
              checked={state.showNotes}
              onChange={(e) => update({ isPublic: true, showNotes: e.target.checked })}
              disabled={pending}
            />
            Show notes
          </label>
          {state.slug && (
            <>
              <button type="button" onClick={copyLink} className={TEXT_BUTTON} aria-live="polite">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1" />
                  <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1" />
                </svg>
                {copied ? 'Link copied' : 'Copy link'}
              </button>
              <Link href={`/p/${state.slug}`} className={TEXT_BUTTON}>
                View public page
              </Link>
            </>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="w-full text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}
