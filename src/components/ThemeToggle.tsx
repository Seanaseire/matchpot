'use client'

import { useSyncExternalStore } from 'react'

import { PILL_BASE, PILL_STYLES, type PillVariant } from '@/components/pill-styles'

/**
 * Light and dark theme toggle. Light is the default.
 *
 * The choice is stored in localStorage under `theme` and applied to <html> as a `.dark`
 * class. The boot script in the root layout applies the saved choice before first paint, so
 * there is no flash. This component handles changes after that.
 *
 * The `.dark` class is the one source of truth. It is read with useSyncExternalStore, which
 * reports "light" on the server and during hydration, then re-renders with the real value.
 * Reading localStorage in useState instead would make the first render differ from the
 * server HTML.
 */

type Theme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'theme'

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

const getSnapshot = (): Theme => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
const getServerSnapshot = (): Theme => 'light'

interface Props {
  variant?: PillVariant
  /**
   * "icon": a round pill button. "bare": an icon with no pill (desktop header, design C).
   * "menu": a full-width row with a label, for the header menu.
   */
  display?: 'icon' | 'bare' | 'menu'
}

export function ThemeToggle({ variant = 'plain', display = 'icon' }: Props) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'

  function toggle() {
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Storage can be blocked (private browsing). The theme still changes for this visit.
    }
  }

  if (display === 'menu') {
    return (
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
      >
        {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        {next === 'dark' ? 'Dark theme' : 'Light theme'}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className={
        display === 'bare'
          ? 'grid size-9 place-items-center rounded-full text-neutral-600 transition hover:bg-black/5 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-neutral-100 dark:focus-visible:outline-white'
          : `${PILL_BASE} grid size-[2.625rem] place-items-center ${PILL_STYLES[variant]}`
      }
    >
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

function SunIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  )
}
