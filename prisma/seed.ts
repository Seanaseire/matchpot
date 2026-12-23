// Loads every paint from data/raw/ into the database, leaving out the rows listed in
// data/excluded.md (rules in src/lib/data-quality.ts). Safe to run again: it replaces the
// imported paints, and keeps paints approved from user submissions (source "community") and
// the brands and ranges they use. Run with: npm run db:seed

import { PrismaClient } from '@prisma/client'

import { inferContainers } from '../src/lib/containers'
import { IMPORTED_SOURCES, RAW_BRANDS, readRawBrand } from '../scripts/lib/raw'

const prisma = new PrismaClient()

async function main() {
  await prisma.$transaction(async (tx) => {
    // Paints from any other source (`community`) are left alone.
    await tx.paint.deleteMany({ where: { source: { in: [...IMPORTED_SOURCES] } } })
    // Ranges left with no paints (only imported ones, now gone) are recreated below as needed.
    await tx.range.deleteMany({ where: { paints: { none: {} } } })

    for (const brand of RAW_BRANDS) {
      const { paints, sources } = readRawBrand(brand)
      await tx.brand.upsert({
        where: { id: brand.id },
        create: { id: brand.id, name: brand.name, aliases: brand.aliases },
        update: { name: brand.name, aliases: brand.aliases },
      })

      const rangeNames = [...new Set(paints.map((p) => p.range).filter((r): r is string => r !== null))]
      await tx.range.createMany({ data: rangeNames.map((name) => ({ brandId: brand.id, name })), skipDuplicates: true })
      const ranges = await tx.range.findMany({ where: { brandId: brand.id } })
      const rangeId = new Map(ranges.map((r) => [r.name, r.id]))

      // A community paint can hold an id the import also wants; the community paint is kept.
      const { count } = await tx.paint.createMany({
        skipDuplicates: true,
        data: paints.map((p) => ({
          id: p.id,
          brandId: brand.id,
          rangeId: p.range ? (rangeId.get(p.range) ?? null) : null,
          name: p.name,
          code: p.code,
          hex: p.hex,
          labL: p.lab.L,
          labA: p.lab.a,
          labB: p.lab.b,
          finish: p.finish,
          type: p.type,
          containers: inferContainers({ brand: brand.id, range: p.range }),
          source: sources.get(p.id)!,
          confidence: 'unverified',
        })),
      })
      const kept = paints.length - count
      console.log(`${brand.name}: ${count} paints, ${rangeNames.length} ranges${kept ? ` (${kept} ids already used by community paints)` : ''}`)
    }
  }, { timeout: 120_000 })
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
