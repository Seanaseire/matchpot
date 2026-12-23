import Link from 'next/link'

// Round icon buttons for small actions (rename, delete, edit), so pages are not full of words.
// Each has a label, read by screen readers and shown as a tooltip.

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white'

const TONES = {
  plain: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100',
  danger: 'text-neutral-600 hover:bg-red-50 hover:text-red-700 dark:text-neutral-400 dark:hover:bg-red-950 dark:hover:text-red-400',
  /** Switched on, for example "Edit colours" while editing. */
  on: 'bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200',
  /** The main action in a dialog. */
  primary: 'bg-neutral-900 text-white shadow-sm hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200',
} as const

export type IconTone = keyof typeof TONES

const shape = (size: 'sm' | 'md') =>
  `inline-grid shrink-0 place-items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40 ${size === 'sm' ? 'size-8' : 'size-10'} ${FOCUS}`

interface Common {
  label: string
  icon: React.ReactNode
  tone?: IconTone
  size?: 'sm' | 'md'
  className?: string
}

export function IconButton({
  label,
  icon,
  tone = 'plain',
  size = 'md',
  className = '',
  ...rest
}: Common & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'>) {
  return (
    <button type="button" aria-label={label} title={label} className={`${shape(size)} ${TONES[tone]} ${className}`} {...rest}>
      {icon}
    </button>
  )
}

export function IconLink({ label, icon, tone = 'plain', size = 'md', className = '', href }: Common & { href: string }) {
  return (
    <Link href={href} aria-label={label} title={label} className={`${shape(size)} ${TONES[tone]} ${className}`}>
      {icon}
    </Link>
  )
}

function Svg({ children, className = 'size-[1.125rem]' }: { children: React.ReactNode; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}

export const PencilIcon = () => (
  <Svg>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="m13.5 6.5 4 4" />
  </Svg>
)

export const TrashIcon = () => (
  <Svg>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Svg>
)

/** For "Edit colours": move, remove and add colours. */
export const SlidersIcon = () => (
  <Svg>
    <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
    <circle cx="15" cy="6" r="2" />
    <circle cx="9" cy="12" r="2" />
    <circle cx="17" cy="18" r="2" />
  </Svg>
)

/** For "Open in generator". */
export const WandIcon = () => (
  <Svg>
    <path d="m4 20 11-11M14 4v2M14 12v2M20 9h-2M10 9H8M17.5 5.5 16 7M17.5 12.5 16 11M10.5 5.5 12 7" />
  </Svg>
)

export const PlusIcon = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

export const CheckIcon = () => (
  <Svg>
    <path d="m5 12 5 5 9-10" />
  </Svg>
)

/** The box used for "My collection" in the menus. */
export const CollectionIcon = () => (
  <Svg>
    <path d="M3 7l9-4 9 4-9 4-9-4z" />
    <path d="M3 7v10l9 4 9-4V7" />
    <path d="M12 11v10" />
  </Svg>
)

/** A flag, for reporting. */
export const FlagIcon = () => (
  <Svg>
    <path d="M5 21V4" />
    <path d="M5 4h12l-2 4 2 4H5" />
  </Svg>
)
