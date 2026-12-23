import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { AddToPaletteButton, type Adder } from '@/components/AddToPaletteButton'
import { ON_COLOUR } from '@/components/button-styles'
import { CollectionToggle, type Collector } from '@/components/CollectionToggle'
import { Comparison } from '@/components/Comparison'
import { ReportColour } from '@/components/ReportColour'
import { attributeLabel } from '@/lib/attributes'
import { getSession } from '@/lib/auth-helpers'
import { containersLabel } from '@/lib/containers'
import { paletteHref } from '@/lib/palette-url'
import { compare } from '@/server/compare'
import { complementOf } from '@/server/palette'
import { getCatalogue } from '@/server/queries/paints'
import { ownedForSession } from '@/server/queries/collection'
import { listPickerProjects } from '@/server/queries/projects'

interface Props {
  params: Promise<{ id: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params
  const paint = (await getCatalogue()).byId.get(id)
  return { title: paint ? `${paint.name} (${paint.brandName})` : 'Paint not found' }
}

export default async function PaintPage({ params, searchParams }: Props) {
  const [{ id }, query, catalogue, session] = await Promise.all([params, searchParams, getCatalogue(), getSession()])
  const paint = catalogue.byId.get(id)
  if (!paint) notFound()

  // Both reads need only the session, so they go together rather than one after the other.
  const full = Boolean(session?.user?.id && session.user.username)
  const [projects, owned] = await Promise.all([
    full ? listPickerProjects(session!.user.id!) : null,
    ownedForSession(session),
  ])
  const adder: Adder = !session?.user?.id
    ? { kind: 'guest' }
    : !session.user.username
      ? { kind: 'incomplete' }
      : { kind: 'account', projects: projects ?? [] }
  const collector: Collector = adder.kind === 'account' ? { kind: 'account', owned: owned?.has(paint.id) ?? false } : adder

  const { result, closeTotal, brands, activeBrand, harmonies, ownedOnly, ownedCount, kinds, activeKind, fallbacks } = compare(
    catalogue,
    { lab: paint.lab, paint },
    query.brand,
    owned && { owned, ownParam: query.own },
    query.kind,
  )
  // Takes the harmonies compare already worked out, rather than finding them a second time.
  const complement = adder.kind === 'account' ? complementOf(catalogue, paint, harmonies) : null

  return (
    <Comparison
      hex={paint.hex}
      title={paint.name}
      subtitle={[paint.brandName, paint.code].filter(Boolean).join(' · ')}
      details={[
        { label: 'Brand', value: paint.brandName },
        { label: 'Range', value: paint.range ?? 'Unknown' },
        { label: 'Code', value: paint.code ?? 'None' },
        { label: 'Hex', value: paint.hex },
        { label: 'Type', value: attributeLabel(paint.type) },
        { label: 'Finish', value: attributeLabel(paint.finish) },
        // Hidden until the brand has been checked (src/lib/containers.ts).
        ...(paint.containers?.length ? [{ label: 'Bottle', value: containersLabel(paint.containers) }] : []),
      ]}
      symbols={{ type: paint.type, finish: paint.finish }}
      result={result}
      closeTotal={closeTotal}
      brands={brands}
      activeBrand={activeBrand}
      owned={owned}
      ownedOnly={ownedOnly}
      ownedCount={ownedCount}
      kinds={kinds}
      activeKind={activeKind}
      fallbacks={fallbacks}
      harmonies={harmonies}
      paletteLink={paletteHref({ from: paint.id })}
      actions={
        <>
          <AddToPaletteButton className={ON_COLOUR} adder={adder} paint={{ id: paint.id, name: paint.name, hex: paint.hex, complement: complement && { name: complement.name, hex: complement.hex } }} />
          <CollectionToggle collector={collector} paintId={paint.id} className={ON_COLOUR} />
          <ReportColour paintId={paint.id} paintName={paint.name} hex={paint.hex} viewer={adder.kind} />
        </>
      }
      basePath={`/paints/${paint.id}`}
    />
  )
}
