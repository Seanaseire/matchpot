'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'

import { BUTTON, SELECTED } from '@/components/button-styles'
import { addToCollection, removeFromCollection } from '@/server/actions/collection'

export type Collector = { kind: 'guest' } | { kind: 'incomplete' } | { kind: 'account'; owned: boolean }

/**
 * "Add to collection" on a paint page. Once added it reads "In my collection" and a second
 * press removes it. The change shows at once; a failed save puts it back and says why.
 */
export function CollectionToggle({
  collector,
  paintId,
  className,
}: {
  collector: Collector
  paintId: string
  /** Replaces the button style, for example with ON_COLOUR. The tick shows the state. */
  className?: string
}) {
  if (collector.kind !== 'account') {
    return (
      <Link
        href={collector.kind === 'guest' ? '/login' : '/welcome'}
        title={collector.kind === 'guest' ? 'Log in to keep track of your paints' : 'Choose a username to keep track of your paints'}
        className={className ?? BUTTON}
      >
        <BoxIcon />
        Add to collection
      </Link>
    )
  }
  return <Toggle initial={collector.owned} paintId={paintId} className={className} />
}

function Toggle({ initial, paintId, className }: { initial: boolean; paintId: string; className: string | undefined }) {
  const [owned, setOwned] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function toggle() {
    const next = !owned
    setOwned(next)
    setError(null)
    startTransition(async () => {
      const result = next ? await addToCollection(paintId) : await removeFromCollection(paintId)
      if (!result.ok) {
        setOwned(!next)
        setError(result.error)
      }
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={owned}
        title={owned ? 'Remove from my collection' : 'Add to my collection'}
        className={className ?? (owned ? SELECTED : BUTTON)}
      >
        {owned ? <CheckIcon /> : <BoxIcon />}
        {owned ? 'In my collection' : 'Add to collection'}
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </>
  )
}

function BoxIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4 9-4V7" />
      <path d="M12 11v10" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12 5 5 9-10" />
    </svg>
  )
}
