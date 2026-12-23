'use client'

import { useState } from 'react'

import { HeaderMenu, type HeaderAccount } from '@/components/HeaderMenu'
import { Logo } from '@/components/Logo'
import { SearchBox } from '@/components/SearchBox'

/**
 * The phone header (design C "Quiet"): the logo and name, then a search icon and the menu.
 * The search icon opens an underlined search field under the bar. The home page has its own
 * large search, so it leaves the icon out.
 */
export function MobileHeaderBar({ account, home }: { account: HeaderAccount; home: boolean }) {
  const [searching, setSearching] = useState(false)

  return (
    <>
      <div className="flex h-14 items-center gap-1 px-4">
        <Logo />
        <span className="flex-1" />
        {!home && (
          <button
            type="button"
            onClick={() => setSearching((s) => !s)}
            aria-expanded={searching}
            aria-label={searching ? 'Close search' : 'Search paints'}
            className="grid size-10 place-items-center rounded-full text-neutral-700 transition hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:text-neutral-300 dark:hover:bg-white/10 dark:focus-visible:outline-white"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              {searching ? (
                <path d="M6 6l12 12M18 6 6 18" />
              ) : (
                <>
                  <circle cx="11" cy="11" r="6" />
                  <path d="m20 20-4.5-4.5" />
                </>
              )}
            </svg>
          </button>
        )}
        <HeaderMenu account={account} />
      </div>
      {searching && (
        <div className="px-4 pb-3">
          <SearchBox size="line" autoFocus />
        </div>
      )}
    </>
  )
}
