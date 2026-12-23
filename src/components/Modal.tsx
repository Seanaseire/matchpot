'use client'

import { useEffect, useId, useRef } from 'react'

/**
 * A modal dialog, using the browser's <dialog>: it traps focus, closes on Escape and returns
 * focus to the button that opened it. A click on the backdrop closes it too.
 */
/**
 * Opens the dialog as this marker, its first child, mounts. React attaches refs in order and
 * focuses autoFocus fields as they mount, so the dialog is open before the fields after the
 * marker take focus. Opened later (in an effect), a field's focus would be lost and the
 * browser would focus the first button, Close.
 */
function openDialog(marker: HTMLSpanElement | null) {
  const dialog = marker?.parentElement as HTMLDialogElement | undefined
  if (dialog && !dialog.open) dialog.showModal()
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // Closing. (Opening is done by the marker below.) Effects run once the dialog is in the
  // page, so the ref is set.
  useEffect(() => {
    const dialog = ref.current!
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-3xl border border-neutral-200 bg-white p-0 text-neutral-900 shadow-2xl backdrop:bg-neutral-950/40 backdrop:backdrop-blur-sm dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
    >
      {open && <span hidden ref={openDialog} />}
      {open && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mt-1 -mr-1 grid size-9 shrink-0 place-items-center rounded-full hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-900 dark:hover:bg-neutral-800 dark:focus-visible:outline-white"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="mt-4">{children}</div>
        </div>
      )}
    </dialog>
  )
}
