// Small symbols beside a paint's name: a drop for a wash, a sparkle for a metallic.
// No hooks, so it works in both server and client components.

interface Props {
  type: string | null
  finish: string | null
  /** Icon size class. */
  size?: string
}

export function PaintSymbols({ type, finish, size = 'size-4' }: Props) {
  const wash = type === 'wash'
  const metallic = finish === 'metallic'
  if (!wash && !metallic) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1 align-middle text-neutral-500 dark:text-neutral-400">
      {wash && (
        <span title="Wash" className="inline-flex">
          <svg aria-hidden="true" viewBox="0 0 24 24" className={size} fill="currentColor">
            <path d="M12 2.5c3.3 4.3 6.5 8 6.5 11.7a6.5 6.5 0 0 1-13 0C5.5 10.5 8.7 6.8 12 2.5Z" />
          </svg>
          <span className="sr-only">Wash</span>
        </span>
      )}
      {metallic && (
        <span title="Metallic" className="inline-flex">
          <svg aria-hidden="true" viewBox="0 0 24 24" className={size} fill="currentColor">
            <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z" />
          </svg>
          <span className="sr-only">Metallic</span>
        </span>
      )}
    </span>
  )
}
