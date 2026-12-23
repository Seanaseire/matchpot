'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState } from 'react'

import { PILL_BASE, PILL_STYLES, type PillVariant } from '@/components/pill-styles'
import { signOutAction } from '@/server/actions/auth'

/**
 * The signed-in account in the header: the username as a pill, opening a short list. A plain
 * disclosure (a button that shows a list), so Tab moves through it as anywhere else. Closes on
 * Escape and on a click outside.
 */
export function AccountMenu({
  username,
  admin = false,
  variant = 'plain',
  display = 'pill',
}: {
  username: string
  /** Shows the Admin link. */
  admin?: boolean
  variant?: PillVariant
  /** "pill": the username in a pill. "icon": a person icon with no pill (desktop header, design C). */
  display?: 'pill' | 'icon'
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        aria-label={display === 'icon' ? `Account: ${username}` : undefined}
        title={display === 'icon' ? username : undefined}
        className={
          display === 'icon'
            ? `grid size-9 place-items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white ${
                open ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-600 hover:bg-black/5 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-100'
              }`
            : `${PILL_BASE} inline-flex max-w-44 items-center gap-1.5 px-4 py-2.5 ${PILL_STYLES[variant]}`
        }
      >
        {display === 'icon' ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
        ) : (
          <>
            <span className="truncate">{username}</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </>
        )}
      </button>
      {open && (
        <div
          id={id}
          className="absolute right-0 z-40 mt-2 w-48 rounded-2xl border border-neutral-200 bg-white p-1.5 text-sm text-neutral-900 shadow-xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
        >
          {display === 'icon' && <p className="truncate px-3 pt-1.5 pb-1 text-xs text-neutral-500">Logged in as {username}</p>}
          <Link
            href="/projects"
            onClick={() => setOpen(false)}
            className="block w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
          >
            Projects
          </Link>
          <Link
            href="/collection"
            onClick={() => setOpen(false)}
            className="block w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
          >
            My collection
          </Link>
          <Link
            href="/submissions"
            onClick={() => setOpen(false)}
            className="block w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
          >
            My submissions
          </Link>
          {admin && (
            <Link
              href="/admin"
              onClick={() => setOpen(false)}
              className="block w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
            >
              Admin
            </Link>
          )}
          <Link
            href="/settings"
            onClick={() => setOpen(false)}
            className="block w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
          >
            Settings
          </Link>
          <form action={signOutAction}>
            <button
              type="submit"
              className="block w-full rounded-xl px-3 py-2 text-left font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
            >
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
