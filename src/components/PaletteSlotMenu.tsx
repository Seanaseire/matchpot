'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'

export interface SlotMenuItem {
  /** Name on desktop, where colours are columns. Shown as a tooltip and read by screen readers. */
  label: string
  /** Name on phones, where colours are rows. Defaults to `label`. */
  phoneLabel?: string
  icon: React.ReactNode
  /** Icon on phones. Defaults to `icon`. */
  phoneIcon?: React.ReactNode
  onSelect: () => void
  disabled?: boolean
  /** Only in the phone menu, for actions that have their own button on desktop. */
  phoneOnly?: boolean
}

// Tailwind's "md" breakpoint, where the palette switches from rows to columns.
const DESKTOP = '(min-width: 48rem)'

function subscribeToWidth(onChange: () => void) {
  const query = window.matchMedia(DESKTOP)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** True on desktop widths. False on the server, then the real value after hydration. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribeToWidth, () => window.matchMedia(DESKTOP).matches, () => false)
}

const ROUND =
  'grid size-10 shrink-0 place-items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-current'

/**
 * The "..." menu on a palette colour. The actions open inside the colour itself, as round
 * buttons in the same style as the lock: a vertical stack under "..." on desktop columns, and
 * a line along the bottom of the row on phones. Closes on Escape, on a click outside, and after
 * choosing an action.
 *
 * On phones the wrapper uses `display: contents`, so the "..." button and the actions become
 * parts of the row's own layout. The row places them (see the order classes in PaletteBoard).
 */
export function PaletteSlotMenu({ name, items }: { name: string; items: SlotMenuItem[] }) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const isDesktop = useIsDesktop()

  // Close on a click outside the button and the actions, or on Escape.
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node
      // Both are on the page while the menu is open.
      if (!button.current!.contains(target) && !panel.current!.contains(target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current!.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="contents md:flex md:flex-col md:items-center md:gap-1">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`Options for ${name}`}
        title="Options"
        className={`${ROUND} order-3 md:order-none ${open ? 'bg-black/25 opacity-100' : 'bg-black/10 opacity-70 hover:opacity-100'}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="currentColor">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>

      {open && (
        <div
          ref={panel}
          id={id}
          role="menu"
          aria-label={`Options for ${name}`}
          className="order-4 flex basis-full justify-end gap-2 md:order-none md:basis-auto md:flex-col md:items-center md:gap-1"
        >
          {items.filter((item) => !(item.phoneOnly && isDesktop)).map((item) => {
            // The name matches the layout in use: "Move left" on desktop, "Move up" on phones.
            const label = isDesktop ? item.label : (item.phoneLabel ?? item.label)
            return (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                aria-label={label}
                title={label}
                onClick={() => {
                  setOpen(false)
                  item.onSelect()
                }}
                className={`${ROUND} bg-black/10 opacity-80 hover:opacity-100 disabled:pointer-events-none disabled:opacity-30`}
              >
                {isDesktop ? item.icon : (item.phoneIcon ?? item.icon)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
