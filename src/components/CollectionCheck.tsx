'use client'

import Link from 'next/link'
import { createContext, useContext, useMemo, useState } from 'react'

import { BUTTON, SELECTED } from '@/components/button-styles'
import { CollectionIcon } from '@/components/IconButton'
import type { CollectionCheck, PaintCheck } from '@/lib/collection-check'
import { legibleOpacity } from '@/lib/colour/contrast'
import { closenessLabel } from '@/lib/search'

interface State {
  check: CollectionCheck
  on: boolean
  toggle: () => void
}

const CheckContext = createContext<State | null>(null)

/**
 * "Check my paints" on a project page. Holds whether it is on, for the button in the page's
 * header (CollectionCheckButton), the summary under it and the marks on each colour. Without a
 * full account (`check` null) the button and marks render nothing.
 */
export function CollectionCheckProvider({ check, children }: { check: CollectionCheck | null; children: React.ReactNode }) {
  const [on, setOn] = useState(false)
  const value = useMemo(() => (check ? { check, on, toggle: () => setOn((o) => !o) } : null), [check, on])
  return <CheckContext.Provider value={value}>{children}</CheckContext.Provider>
}

/** The collection icon and "Check my paints", selected while on. Nothing when there is nothing to check. */
export function CollectionCheckButton() {
  const state = useContext(CheckContext)
  if (!state || Object.keys(state.check).length === 0) return null
  return (
    <button type="button" aria-pressed={state.on} onClick={state.toggle} className={state.on ? SELECTED : BUTTON}>
      <CollectionIcon />
      Check my paints
    </button>
  )
}

/** "You own 3 of 10 paints here", under the header while the check is on. */
export function CollectionCheckSummary({ className = '' }: { className?: string }) {
  const state = useContext(CheckContext)
  if (!state) return null
  const checks = Object.values(state.check)
  const owned = checks.filter((c) => c.owned).length
  const anyClose = owned > 0 || checks.some((c) => !c.owned && c.standIns.length > 0)
  return (
    // Always in the page, so screen readers announce it when it fills in.
    <p role="status" className={`text-sm text-neutral-600 empty:hidden dark:text-neutral-400 ${className}`}>
      {state.on && checks.length > 0 && (
        <>
          You own {owned} of {checks.length} {checks.length === 1 ? 'paint' : 'paints'} here.
          {!anyClose && (
            <>
              {' '}
              <Link href="/collection" className="font-medium underline underline-offset-4 hover:no-underline">
                Add paints to your collection
              </Link>
            </>
          )}
        </>
      )}
    </p>
  )
}

/**
 * Under a colour's name while "Check my paints" is on: "Owned", or "Not owned" with the closest
 * owned stand-ins. Nothing for a colour the check does not know (added since the page loaded).
 */
export function ColourOwnership({ paintId, background }: { paintId: string; /** The colour it sits on, for legible text. */ background: string }) {
  const state = useContext(CheckContext)
  const check = state?.on ? state.check[paintId] : undefined
  if (!check) return null
  return check.owned ? <OwnedPill /> : <NotOwned check={check} background={background} />
}
function OwnedPill() {
  return (
    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-black/15 px-2 py-0.5 text-xs font-semibold">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 5 5 9-10" />
      </svg>
      Owned
    </span>
  )
}

function NotOwned({ check, background }: { check: Extract<PaintCheck, { owned: false }>; background: string }) {
  return (
    <div className="mt-1.5 min-w-0">
      {/* Solid white, so it stands out on any colour and stays readable. */}
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-neutral-900 shadow-sm ring-1 ring-black/15">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
        Not owned
      </span>
      {check.standIns.length === 0 ? (
        <p className="mt-1 text-xs" style={{ opacity: legibleOpacity(background, 0.8) }}>Nothing close in your paints.</p>
      ) : (
        <>
          <p className="mt-1.5 text-xs font-semibold">You have</p>
          <ul className="mt-0.5 space-y-0.5">
            {check.standIns.map((s) => (
              <li key={s.id} className="min-w-0">
                <Link
                  href={`/paints/${s.id}`}
                  title={`${s.name}, ${[s.brandName, s.code].filter(Boolean).join(' ')}: ${closenessLabel(s.distance).toLowerCase()}`}
                  className="flex min-w-0 items-center gap-1.5 rounded text-xs hover:underline focus-visible:outline-2 focus-visible:outline-current"
                >
                  <span aria-hidden="true" className="size-3 shrink-0 rounded-full border border-current/40" style={{ backgroundColor: s.hex }} />
                  <span className="truncate">
                    {s.name}
                    <span style={{ opacity: legibleOpacity(background, 0.8) }}> · {s.brandName}</span>
                    <span className="sr-only">, {closenessLabel(s.distance).toLowerCase()}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
