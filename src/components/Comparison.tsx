import Link from 'next/link'

import { BrandSelect } from '@/components/BrandSelect'
import { BUTTON, ON_COLOUR, SELECTED } from '@/components/button-styles'
import { DifferenceTip } from '@/components/DifferenceTip'
import { Harmonies } from '@/components/Harmonies'
import { CollectionIcon } from '@/components/IconButton'
import { KindToggles } from '@/components/KindToggles'
import { LegalLinksInline } from '@/components/LegalLinks'
import { PaintSymbols } from '@/components/PaintSymbols'
import { attributeLabel } from '@/lib/attributes'
import { SiteHeader } from '@/components/SiteHeader'
import { legibleOpacity, textColourOn } from '@/lib/colour/contrast'
import type { Harmony } from '@/lib/colour/harmony'
import { TRANSPARENT_TYPES, type Fallbacks, type Match, type MatchResult } from '@/lib/colour/match'
import type { MatchKind } from '@/lib/match-kind'
import { matchesHref } from '@/lib/match-url'
import { closenessLabel, type SearchablePaint } from '@/lib/search'

export interface Detail {
  label: string
  value: string
}

interface Props {
  /** Large swatch colour. */
  hex: string
  title: string
  subtitle?: string
  details: Detail[]
  result: MatchResult
  /** Close matches before the cap, to say when the list is cut. */
  closeTotal: number
  brands: Array<{ id: string; name: string; count: number }>
  activeBrand: string | null
  /** Page path without a query, for the brand filter links. */
  basePath: string
  /** Wash and metallic symbols beside the title. Left out for a bare colour. */
  symbols?: { type: string | null; finish: string | null }
  harmonies: Harmony<SearchablePaint>[] | null
  /** Link to the palette generator, starting from this paint or colour. */
  paletteLink: string
  /** Buttons for an account, on paint pages only: add to palette, add to collection. */
  actions?: React.ReactNode
  /** Paint ids the viewer owns, to mark matches. Null without an account. */
  owned: ReadonlySet<string> | null
  /** Whether "Only paints I own" is on. */
  ownedOnly: boolean
  /** Matches the viewer owns, for the toggle. */
  ownedCount: number | null
  /** Type filters to offer beside the brand (only or no metallics, washes). */
  kinds: MatchKind[]
  activeKind: MatchKind | null
  /** Shown instead of an empty list, when the paint has no matches at all. */
  fallbacks?: Fallbacks | null
}

/**
 * Design C "Quiet". The paint is a colour panel with its text in the matching ink colour:
 * across the top of the page on phones, the left half of the page on desktop. Matches have no
 * card borders, and each shows the paint's colour and the match side by side.
 */
export function Comparison({ hex, title, subtitle, details, result, closeTotal, brands, activeBrand, basePath, symbols, harmonies, paletteLink, actions, owned, ownedOnly, ownedCount, kinds, activeKind, fallbacks = null }: Props) {
  const transparent = !!symbols?.type && TRANSPARENT_TYPES.has(symbols.type)
  // See-through paints fade from white at the top to full colour where the text starts, so the
  // ink colour (chosen for the full colour) stays readable: above the text on phones (--fade),
  // by the middle of the tall desktop panel.
  const panel = {
    '--swatch': hex,
    '--ink': textColourOn(hex),
    ...(transparent ? { backgroundImage: `linear-gradient(to bottom, #ffffff, ${hex} var(--fade))` } : {}),
  } as React.CSSProperties
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      {/* grid-cols-1 caps the column at the screen width. Without it, the column grows to fit the
          longest one-line text (truncated names), and the page overflows on phones. */}
      {/* Phones: paint, matches, then harmonies, which is the source order. Desktop: the paint
          panel fills the left of the page (it stays put while the right scrolls); matches, then
          harmonies, on the right. */}
      <main className="grid grid-cols-1 gap-8 pb-16 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:grid-rows-[auto_1fr] md:gap-0 md:pb-0">
        <section
          aria-labelledby="paint-title"
          style={panel}
          className="flex min-h-72 flex-col justify-end border-b border-black/5 bg-(--swatch) px-4 pt-16 pb-6 text-(--ink) [--fade:3.5rem] md:sticky md:border-0 md:[--fade:55%] md:top-16 md:col-start-1 md:row-span-2 md:row-start-1 md:h-[calc(100dvh-4rem)] md:min-h-0 md:p-10 lg:p-12"
        >
          <h1 id="paint-title" className="flex items-center gap-3 text-4xl font-bold tracking-tight md:text-5xl [&_*]:!text-current">
            {title}
            {symbols && <PaintSymbols type={symbols.type} finish={symbols.finish} size="size-6" />}
          </h1>
          {subtitle && <p className="mt-1 md:text-lg" style={{ opacity: legibleOpacity(hex, 0.8) }}>{subtitle}</p>}
          <dl className="mt-5 grid max-w-sm grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm md:mt-6 md:gap-y-2">
            {details.map((d) => (
              <div key={d.label} className="contents">
                <dt style={{ opacity: legibleOpacity(hex, 0.7) }}>{d.label}</dt>
                <dd className="font-medium">{d.value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-2 md:mt-8 md:gap-x-6">
            <Link href={paletteLink} className={ON_COLOUR}>
              {/* An icon first, like the other actions, so the words line up when they stack on phones. */}
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M9 5v14M15 5v14" />
              </svg>
              Make a palette
            </Link>
            {actions}
          </div>
        </section>

        <section aria-labelledby="matches-title" className="px-4 md:col-start-2 md:row-start-1 md:px-10 md:pt-8 lg:px-12">
          <h2 id="matches-title" className="sr-only">
            Matches
          </h2>
          <div className="mb-6 flex flex-wrap items-center gap-3 empty:hidden">
            <BrandSelect
              // A new key per page and filter, so the dropdown shows the right brand after navigating.
              key={`${basePath}?${activeBrand ?? ''}&${ownedOnly}&${activeKind ?? ''}`}
              brands={brands}
              active={activeBrand}
              basePath={basePath}
              own={ownedOnly}
              kind={activeKind}
              total={brands.reduce((sum, b) => sum + b.count, 0)}
            />
            <KindToggles kinds={kinds} active={activeKind} basePath={basePath} brand={activeBrand} own={ownedOnly} />
            {/* Only when some match is owned. Kept while on, so it can always be turned off. */}
            {ownedCount !== null && (ownedCount > 0 || ownedOnly) && (
              <Link
                href={matchesHref(basePath, { brand: ownedOnly ? activeBrand : null, own: !ownedOnly, kind: activeKind })}
                scroll={false}
                aria-current={ownedOnly ? 'true' : undefined}
                // The same look as "Check my paints" on project pages.
                className={ownedOnly ? SELECTED : BUTTON}
              >
                <CollectionIcon />
                Only paints I own ({ownedCount})
              </Link>
            )}
          </div>
          <MatchList
            exact={result.exact}
            close={result.close}
            owned={owned}
            baseHex={hex}
            baseType={symbols?.type ?? null}
            fallbacks={fallbacks}
            empty={ownedOnly ? 'None of your paints is a match.' : 'No matches.'}
            note={closeTotal > result.close.length ? `Showing the closest ${result.exact.length + result.close.length} of ${result.exact.length + closeTotal}.` : undefined}
          />
        </section>

        {/* The harmonies, after the matches, with Terms and Privacy under them on desktop.
            Comparison pages have no fixed corner links (LegalLinks), so nothing sits over the panel. */}
        <div className="md:col-start-2 md:row-start-2 md:self-start">
          <Harmonies harmonies={harmonies} baseHex={hex} baseLabel={title} />
          <LegalLinksInline className="hidden px-10 pb-8 md:flex lg:px-12" />
        </div>
      </main>
    </div>
  )
}

/** Plural words for a paint type, for the fallback text: "No washes from other brands are close." */
const TYPE_WORDS: Record<string, string> = { contrast: 'contrast paints', wash: 'washes', glaze: 'glazes', ink: 'inks', effect: 'effect paints' }

/** Exact and close matches as one list, closest first, so the exact ones lead and stand out. */
function MatchList({
  exact,
  close,
  empty,
  note,
  owned,
  baseHex,
  baseType,
  fallbacks,
}: {
  exact: Match[]
  close: Match[]
  empty: string
  note?: string
  owned: ReadonlySet<string> | null
  baseHex: string
  baseType: string | null
  /** When the paint has no matches at all, what to show instead. */
  fallbacks: Fallbacks | null
}) {
  const total = exact.length + close.length
  const row = (m: Match, isExact: boolean) => (
    <MatchRow key={m.paint.id} match={m} exact={isExact} owned={owned?.has(m.paint.id) ?? false} baseHex={baseHex} baseType={baseType} />
  )
  const list = (matches: Match[]) => (
    <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">{matches.map((m) => row(m, false))}</ul>
  )
  const words = (baseType && TYPE_WORDS[baseType]) ?? 'paints'
  // No visible heading: the section has a screen-reader one, and the exact rows mark themselves.
  return (
    <div className="mb-8">
      {total === 0 && fallbacks && (fallbacks.nearest.length > 0 || fallbacks.otherType.length > 0) ? (
        <>
          <p className="text-neutral-600 dark:text-neutral-400">No {words} from other brands are close to this one.</p>
          {fallbacks.nearest.length > 0 && (
            <>
              <h3 className="mt-6 mb-2 font-semibold">Nearest {words}</h3>
              {list(fallbacks.nearest)}
            </>
          )}
          {fallbacks.otherType.length > 0 && (
            <>
              <h3 className="mt-8 font-semibold">Same colour, different type</h3>
              <p className="mt-0.5 mb-2 text-sm text-neutral-600 dark:text-neutral-400">
                These cover or shade differently, so use them as a guide to the colour.
              </p>
              {list(fallbacks.otherType)}
            </>
          )}
        </>
      ) : total === 0 ? (
        <p className="text-neutral-600 dark:text-neutral-400">{empty}</p>
      ) : (
        <ul className="divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
          {exact.map((m) => row(m, true))}
          {close.map((m) => row(m, false))}
        </ul>
      )}
      {note && <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">{note}</p>}
    </div>
  )
}

/**
 * A swatch's background. See-through paints (washes, contrast and the like) fade to white, as
 * they look over a white undercoat: thin on raised areas, full colour where they pool.
 */
function swatchStyle(hex: string, type: string | null | undefined, direction = 'to bottom'): React.CSSProperties {
  return type && TRANSPARENT_TYPES.has(type) ? { backgroundImage: `linear-gradient(${direction}, #ffffff, ${hex})` } : { backgroundColor: hex }
}

/**
 * Type and finish for a match row. Left out when they are the default (matt paint), and for
 * wash and metallic, which the symbols beside the name already show.
 */
function rowAttributes(p: SearchablePaint): string | null {
  const parts = [
    // Left out when the range says it already ("Contrast" in Citadel's Contrast range).
    p.type && p.type !== 'paint' && p.type !== 'wash' && p.type.toLowerCase() !== (p.range ?? '').toLowerCase() ? p.type : null,
    p.finish && p.finish !== 'matt' && p.finish !== 'metallic' ? p.finish : null,
  ]
  const text = parts.filter(Boolean).join(', ')
  return text ? attributeLabel(text) : null
}

function MatchRow({ match, exact, owned, baseHex, baseType }: { match: Match; exact: boolean; owned: boolean; baseHex: string; baseType: string | null }) {
  const p = match.paint as SearchablePaint
  return (
    // The link covers the whole row through its ::after. The difference button sits above it,
    // outside the link, so it can be hovered, focused or tapped without opening the paint.
    // Exact matches get a tinted row and a dark pill, so they stand out at the top of the list.
    <li
      className={`relative flex items-center gap-4 px-4 py-3 ${
        exact ? 'bg-neutral-100 hover:bg-neutral-200/70 dark:bg-neutral-900 dark:hover:bg-neutral-800' : 'hover:bg-neutral-50 dark:hover:bg-neutral-900'
      }`}
    >
      <Link
        href={`/paints/${p.id}`}
        className="flex min-w-0 flex-1 items-center gap-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-neutral-900 dark:focus-visible:after:outline-white"
      >
        {/* The paint's colour and the match side by side, to compare at a glance. */}
        <span className="flex h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-neutral-200 md:w-20 dark:border-neutral-800">
          <span className="flex-1" style={swatchStyle(baseHex, baseType)} />
          <span className="flex-1" style={swatchStyle(p.hex, p.type)} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="truncate">{p.name}</span>
            <PaintSymbols type={p.type} finish={p.finish} />
            {owned && <OwnedMark />}
          </span>
          <span className="block truncate text-sm text-neutral-600 dark:text-neutral-400">
            {[p.brandName, p.code, p.range, rowAttributes(p)].filter(Boolean).join(' · ')}
          </span>
        </span>
      </Link>
      <span className="relative z-10 shrink-0 text-right">
        {exact ? (
          <span className="block">
            <span className="mb-0.5 inline-block rounded-full bg-neutral-900 px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-neutral-900">
              Exact<span className="max-sm:sr-only"> match</span>
            </span>
          </span>
        ) : (
          <span className="block text-sm font-medium">{closenessLabel(match.distance)}</span>
        )}
        <DifferenceTip id={`diff-${p.id}`} distance={match.distance} />
      </span>
    </li>
  )
}


/** Marks a match that is in the viewer's collection. */
function OwnedMark() {
  return (
    // On phones only the tick shows, so the paint name keeps the room.
    <span title="In my collection" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 p-1 text-xs font-semibold sm:px-2 sm:py-0.5 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 5 5 9-10" />
      </svg>
      <span className="max-sm:sr-only">Owned</span>
    </span>
  )
}