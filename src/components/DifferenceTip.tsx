'use client'

import { useState } from 'react'

/**
 * "Difference 2.6" with a small tooltip explaining the number.
 * Opens on hover and keyboard focus (CSS), and on tap, since touch screens have neither.
 */
export function DifferenceTip({ id, distance }: { id: string; distance: number }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="group/tip relative inline-block">
      <button
        type="button"
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
        className="inline-flex cursor-help items-center rounded text-xs text-neutral-600 dark:text-neutral-400 underline decoration-neutral-400 decoration-dotted underline-offset-2 hover:text-neutral-900 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white"
      >
        Difference {distance.toFixed(1)}
      </button>
      <span
        id={id}
        role="tooltip"
        className={`pointer-events-none absolute right-0 bottom-full z-20 mb-2 w-64 rounded-xl bg-neutral-900 px-3 py-2 text-left text-xs leading-relaxed text-white dark:bg-neutral-100 dark:text-neutral-900 shadow-lg transition-opacity group-hover/tip:visible group-hover/tip:opacity-100 group-has-focus-visible/tip:visible group-has-focus-visible/tip:opacity-100 ${
          open ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
      >
        How different the two colours look, measured with CIEDE2000. 0 means identical. Up to 2 is
        hard to tell apart, up to 4 is very close, and up to 8 is close but noticeable side by side.
      </span>
    </span>
  )
}
