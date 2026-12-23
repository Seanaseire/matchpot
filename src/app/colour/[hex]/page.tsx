import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { Comparison } from '@/components/Comparison'
import { hexToLab, normaliseHex } from '@/lib/colour/convert'
import { paletteHref } from '@/lib/palette-url'
import { getSession } from '@/lib/auth-helpers'
import { compare } from '@/server/compare'
import { ownedForSession } from '@/server/queries/collection'
import { getCatalogue } from '@/server/queries/paints'

interface Props {
  /** Hex without the #, for example "A32F26". */
  params: Promise<{ hex: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const hex = normaliseHex((await params).hex)
  return { title: hex ? `Paints near ${hex}` : 'Colour not found' }
}

/** Nearest paints to a colour that is not itself a paint. */
export default async function ColourPage({ params, searchParams }: Props) {
  const [{ hex: raw }, query, catalogue, session] = await Promise.all([params, searchParams, getCatalogue(), getSession()])
  const hex = normaliseHex(raw)
  if (!hex) notFound()

  const owned = await ownedForSession(session)
  const { result, closeTotal, brands, activeBrand, harmonies, ownedOnly, ownedCount, kinds, activeKind } = compare(
    catalogue,
    { lab: hexToLab(hex) },
    query.brand,
    owned && { owned, ownParam: query.own },
    query.kind,
  )

  return (
    <Comparison
      hex={hex}
      title={hex}
      subtitle="A colour, not a paint"
      details={[{ label: 'Hex', value: hex }]}
      result={result}
      closeTotal={closeTotal}
      brands={brands}
      activeBrand={activeBrand}
      owned={owned}
      ownedOnly={ownedOnly}
      ownedCount={ownedCount}
      kinds={kinds}
      activeKind={activeKind}
      harmonies={harmonies}
      paletteLink={paletteHref({ hex: hex.slice(1) })}
      basePath={`/colour/${hex.slice(1)}`}
    />
  )
}
