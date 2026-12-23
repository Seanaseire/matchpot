'use client'

import { useRef } from 'react'

// The EyeDropper API (Chrome and Edge) picks a colour from anywhere on screen. Not in TypeScript's DOM types yet.
interface EyeDropperApi {
  open(): Promise<{ sRGBHex: string }>
}
declare global {
  interface Window {
    EyeDropper?: new () => EyeDropperApi
  }
}

/** The dropper drawing, for buttons that are not EyeDropperButton. */
export function DropperIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m2 22 1-1h3l9-9M3 21v-3l9-9M15 6l3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z" />
    </svg>
  )
}

/**
 * A button that picks a colour from the screen and calls `onPick` with "#rrggbb". Icon only
 * unless it has `children`, which become its visible label.
 *
 * It uses the EyeDropper API where the browser has it, and the browser's own colour picker
 * otherwise (most have a dropper in it). `onStart` runs when the button is pressed.
 */
export function EyeDropperButton({
  onPick,
  onStart,
  className,
  iconClassName = 'size-5',
  children,
}: {
  onPick: (hex: string) => void
  onStart?: () => void
  className: string
  iconClassName?: string
  children?: React.ReactNode
}) {
  const colourInput = useRef<HTMLInputElement>(null)

  async function pickFromScreen() {
    onStart?.()
    if (window.EyeDropper) {
      try {
        const { sRGBHex } = await new window.EyeDropper().open()
        onPick(sRGBHex.toLowerCase())
      } catch {
        // Cancelled with Escape.
      }
      return
    }
    colourInput.current?.click()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void pickFromScreen()}
        aria-label={children ? undefined : 'Pick a colour from the screen'}
        title={children ? undefined : 'Pick a colour'}
        className={className}
      >
        <DropperIcon className={iconClassName} />
        {children}
      </button>
      {/* Fallback for browsers without the EyeDropper API: their own colour picker. */}
      <input
        ref={colourInput}
        type="color"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => onPick(e.target.value.toLowerCase())}
      />
    </>
  )
}
