/**
 * Example public projects for /explore, owned by the `matchpot` account: Warhammer armies and
 * Tamiya cars, coloured after their box art.
 *
 *     npx tsx scripts/seed-explore.ts             create or update the projects
 *     npx tsx scripts/seed-explore.ts --dry-run   print the chosen paints, change nothing
 *     npx tsx scripts/seed-explore.ts --remove    delete every project of the matchpot account
 *
 * A non-local database additionally requires --allow-remote, to make the target explicit.
 *
 * Uses DATABASE_URL (from .env.local locally). Creating the example account also requires
 * EXPLORE_ACCOUNT_EMAIL. Running it again updates the projects in place
 * (matched by name), keeping their share links and publish dates.
 *
 * Warhammer colours name the Citadel paints Games Workshop uses for its own box art. Tamiya
 * colours are picked from the box art and matched to the nearest Tamiya paint (CIEDE2000).
 */

import { existsSync } from 'node:fs'

import { PrismaClient } from '@prisma/client'

import { deltaE2000 } from '../src/lib/colour/ciede2000'
import { hexToLab } from '../src/lib/colour/convert'
import { projectSlug, slugTag } from '../src/lib/community'

if (!process.env.DATABASE_URL && existsSync('.env.local')) process.loadEnvFile('.env.local')

const db = new PrismaClient()

const ACCOUNT = { username: 'matchpot', name: 'Matchpot' }

/** A Citadel paint by name, or a box art colour matched to the nearest Tamiya paint. */
type Colour =
  | { citadel: string; note: string }
  | { tamiya: string; note: string; metallic?: boolean; finish?: 'gloss' | 'matt'; /** Use this Tamiya code instead of the nearest. */ code?: string }

interface ProjectSpec {
  name: string
  palettes: Array<{ name: string; colours: Colour[] }>
}

const PROJECTS: ProjectSpec[] = [
  {
    name: 'Ultramarines Intercessors',
    palettes: [
      {
        name: 'Armour',
        colours: [
          { citadel: 'Macragge Blue', note: 'Armour base coat' },
          { citadel: 'Nuln Oil', note: 'Shade into the recesses and around the trim' },
          { citadel: 'Calgar Blue', note: 'Edge highlight on the armour plates' },
          { citadel: 'Fenrisian Grey', note: 'Fine top highlight on the sharpest edges' },
          { citadel: 'Abaddon Black', note: 'Bolt rifle casing, joints and soft armour' },
        ],
      },
      {
        name: 'Details',
        colours: [
          { citadel: 'Retributor Armour', note: 'Aquila on the chest and helmet trim' },
          { citadel: 'Leadbelcher', note: 'Gun metal: barrels, magazines and vents' },
          { citadel: 'Mephiston Red', note: 'Purity seal wax and eye lenses' },
          { citadel: 'Rakarth Flesh', note: 'Purity seal parchment' },
          { citadel: 'White Scar', note: 'Chapter symbol on the shoulder pad' },
        ],
      },
    ],
  },
  {
    name: 'Ford GT (Tamiya 1/24)',
    palettes: [
      {
        name: 'Body',
        colours: [
          { tamiya: '#2457C8', metallic: true, note: 'Liquid Blue body. Several thin coats, then clear' },
          { tamiya: '#141414', finish: 'gloss', note: 'Front splitter, side sills and rear diffuser' },
          { tamiya: '#B9BDC1', metallic: true, note: 'Wheels' },
          { tamiya: '#C8102E', note: 'Brake calipers' },
        ],
      },
      {
        name: 'Interior',
        colours: [
          { tamiya: '#B4B6B8', note: 'Seats and door cards' },
          { tamiya: '#2B2B2B', finish: 'matt', note: 'Dashboard and tyres' },
        ],
      },
    ],
  },
  {
    name: 'Blood Angels Sanguinary Guard',
    palettes: [
      {
        name: 'Gold armour',
        colours: [
          { citadel: 'Retributor Armour', note: 'Armour, masks and wings' },
          { citadel: 'Reikland Fleshshade', note: 'Shade over all the gold' },
          { citadel: 'Liberator Gold', note: 'Highlight on the raised areas' },
          { citadel: 'Stormhost Silver', note: 'Sharp edge highlight on the gold' },
        ],
      },
      {
        name: 'Robes and details',
        colours: [
          { citadel: 'Mephiston Red', note: 'Robes and tabards' },
          { citadel: 'Khorne Red', note: 'Robe shading in the folds' },
          { citadel: 'Evil Sunz Scarlet', note: 'Robe highlights' },
          { citadel: 'Abaddon Black', note: 'Under-armour and weapon grips' },
          { citadel: 'Ushabti Bone', note: 'Parchment and scrolls' },
        ],
      },
    ],
  },
  {
    name: 'Mazda 787B Le Mans winner (Tamiya 1/24)',
    palettes: [
      {
        name: 'Renown livery',
        colours: [
          { tamiya: '#F26A21', finish: 'gloss', note: 'Orange: nose, top of the doors and rear wing' },
          { tamiya: '#00956A', finish: 'gloss', note: 'Green: lower body. Mask after the orange. The nearest Tamiya green: add a touch of blue for the box art turquoise' },
          { tamiya: '#F4F4F1', finish: 'gloss', note: 'Number roundels and wheels' },
          { tamiya: '#151515', finish: 'gloss', note: 'Cockpit surround and splitter' },
        ],
      },
      {
        name: 'Engine and running gear',
        colours: [
          { tamiya: '#BFC2C5', metallic: true, note: 'Rotary engine casing and exhausts' },
          { tamiya: '#4A4D52', metallic: true, note: 'Suspension and brake discs' },
          { tamiya: '#2B2B2B', finish: 'matt', note: 'Tyres' },
        ],
      },
    ],
  },
  {
    name: 'Death Guard Plague Marines',
    palettes: [
      {
        name: 'Armour',
        colours: [
          { citadel: 'Death Guard Green', note: 'Armour base coat' },
          { citadel: 'Agrax Earthshade', note: 'All-over shade for a grimy look' },
          { citadel: 'Ushabti Bone', note: 'Edge highlight on the armour and horns' },
          { citadel: 'Balthasar Gold', note: 'Brass trim and icons' },
          { citadel: 'Leadbelcher', note: 'Weapons and exposed metal' },
        ],
      },
      {
        name: 'Corruption',
        colours: [
          { citadel: 'Rhinox Hide', note: 'Leather, pouches and tentacles' },
          { citadel: 'Bugman Glow', note: 'Exposed flesh and sores' },
          { citadel: 'Typhus Corrosion', note: 'Rust and grime on metal and lower legs' },
          { citadel: 'Ryza Rust', note: 'Drybrush over the corrosion' },
          { citadel: 'Nurgles Rot', note: 'Slime and pus, glossy' },
        ],
      },
    ],
  },
  {
    name: 'Lancia Stratos Turbo Alitalia (Tamiya 1/24)',
    palettes: [
      {
        name: 'Alitalia livery',
        colours: [
          { tamiya: '#F4F4F0', finish: 'gloss', note: 'White body' },
          { tamiya: '#008C45', finish: 'gloss', note: 'Alitalia green: bonnet stripes and flanks' },
          { tamiya: '#D0202E', finish: 'gloss', note: 'Red: roof stripe and wheels' },
          { tamiya: '#151515', finish: 'matt', note: 'Front spoiler, lower body and grilles' },
        ],
      },
      {
        name: 'Cockpit',
        colours: [
          { tamiya: '#3A3C3F', finish: 'matt', note: 'Dashboard and seats' },
          { tamiya: '#BFC2C5', metallic: true, note: 'Roll cage and fittings' },
          { tamiya: '#2B2B2B', finish: 'matt', note: 'Tyres' },
        ],
      },
    ],
  },
  {
    name: 'Necron Warriors',
    palettes: [
      {
        name: 'Sautekh metal',
        colours: [
          { citadel: 'Leadbelcher', note: 'Body and gauss flayer' },
          { citadel: 'Nuln Oil', note: 'All-over shade' },
          { citadel: 'Necron Compound', note: 'Drybrush to bring the metal back up' },
          { citadel: 'Abaddon Black', note: 'Cables and ribs' },
        ],
      },
      {
        name: 'Gauss glow',
        colours: [
          { citadel: 'Warpstone Glow', note: 'Glow base: eyes and the gauss rods' },
          { citadel: 'Moot Green', note: 'Glow highlight' },
          { citadel: 'White Scar', note: 'Tiny dot at the brightest point' },
        ],
      },
    ],
  },
  {
    name: 'Subaru Impreza WRC 2001 (Tamiya 1/24)',
    palettes: [
      {
        name: 'Rally livery',
        colours: [
          { tamiya: '#1F47A8', code: 'TS-50', note: 'WR Blue body' },
          { tamiya: '#BFD630', finish: 'gloss', note: 'Lime-yellow stripes (or use the decals)' },
          { tamiya: '#C8A951', metallic: true, note: 'Gold wheels' },
          { tamiya: '#151515', finish: 'gloss', note: 'Window surrounds, grille and mirrors' },
        ],
      },
      {
        name: 'Interior',
        colours: [
          { tamiya: '#3A3C3F', finish: 'matt', note: 'Dashboard and seats' },
          { tamiya: '#BFC2C5', metallic: true, note: 'Roll cage' },
          { tamiya: '#2B2B2B', finish: 'matt', note: 'Tyres' },
        ],
      },
    ],
  },
  {
    name: 'Stormcast Eternals Vindictors',
    palettes: [
      {
        name: 'Gold armour',
        colours: [
          { citadel: 'Retributor Armour', note: 'Armour' },
          { citadel: 'Reikland Fleshshade', note: 'Shade over all the gold' },
          { citadel: 'Liberator Gold', note: 'Highlight' },
          { citadel: 'Stormhost Silver', note: 'Edge highlight' },
        ],
      },
      {
        name: 'Cloth and weapons',
        colours: [
          { citadel: 'Macragge Blue', note: 'Shield faces, loincloth edges and cloaks' },
          { citadel: 'Leadbelcher', note: 'Stormspear blades' },
          { citadel: 'Mephiston Red', note: 'Helmet plume' },
          { citadel: 'Abaddon Black', note: 'Straps and spear hafts' },
        ],
      },
    ],
  },
  {
    name: 'Grasshopper (Tamiya RC)',
    palettes: [
      {
        name: 'Body',
        colours: [
          { tamiya: '#F5F5F2', finish: 'gloss', note: 'White body' },
          { tamiya: '#D7262C', finish: 'gloss', note: 'Red stripe' },
          { tamiya: '#2EA44F', finish: 'gloss', note: 'Green stripe' },
          { tamiya: '#1C2D6B', finish: 'gloss', note: 'Navy lettering and number' },
        ],
      },
      {
        name: 'Chassis and wheels',
        colours: [
          { tamiya: '#151515', finish: 'matt', note: 'Tub chassis, roll bar and dampers' },
          { tamiya: '#EDEDEA', finish: 'matt', note: 'Wheels' },
          { tamiya: '#C8CACC', metallic: true, note: 'Spot lamp rims' },
        ],
      },
    ],
  },
  {
    name: 'Leviathan Tyranids',
    palettes: [
      {
        name: 'Carapace',
        colours: [
          { citadel: 'Naggaroth Night', note: 'Carapace base coat' },
          { citadel: 'Druchii Violet', note: 'Shade into the carapace ridges' },
          { citadel: 'Xereus Purple', note: 'Carapace highlight' },
          { citadel: 'Genestealer Purple', note: 'Edge highlight' },
        ],
      },
      {
        name: 'Skin and talons',
        colours: [
          { citadel: 'Wraithbone', note: 'Skin base coat' },
          { citadel: 'Seraphim Sepia', note: 'Shade the skin folds' },
          { citadel: 'Pallid Wych Flesh', note: 'Skin highlight' },
          { citadel: 'Rhinox Hide', note: 'Talon and claw tips' },
          { citadel: 'Pink Horror', note: 'Mouths and tongues' },
          { citadel: 'Mephiston Red', note: 'Eyes and venom sacs' },
        ],
      },
    ],
  },
  {
    name: 'Lunch Box (Tamiya RC)',
    palettes: [
      {
        name: 'Body',
        colours: [
          { tamiya: '#FFD21F', code: 'TS-16', note: 'Yellow body' },
          { tamiya: '#F07A1F', finish: 'gloss', note: 'Orange lightning bolt' },
          { tamiya: '#D52B1E', finish: 'gloss', note: 'Red lettering' },
          { tamiya: '#151515', finish: 'gloss', note: 'Window frames and bumper mounts' },
        ],
      },
      {
        name: 'Running gear',
        colours: [
          { tamiya: '#C8CACC', metallic: true, note: 'Chrome bumper, grille and roll bar' },
          { tamiya: '#FFD21F', finish: 'matt', note: 'Wheels' },
          { tamiya: '#2B2B2B', finish: 'matt', note: 'Tyres and chassis' },
        ],
      },
    ],
  },
]

// Citadel lists some paints in several ranges. Take the brush-on one.
const CITADEL_RANGE_ORDER = ['Base', 'Layer', 'Shade', 'Technical', 'Dry', 'Contrast', 'Glaze']
// Car bodies are sprayed or brushed, not airbrushed with aircraft colours.
const TAMIYA_RANGES = new Set(['Tamiya Spray', 'Acrylics Mini Gloss', 'Acrylics Mini Flat', 'Lacquer Paint'])

type Row = { id: string; brandId: string; name: string; code: string | null; hex: string; range: string | null; type: string | null; finish: string | null; lab: { L: number; a: number; b: number } }

async function loadPaints(): Promise<Row[]> {
  const rows = await db.paint.findMany({
    where: { brandId: { in: ['citadel', 'tamiya'] } },
    select: { id: true, brandId: true, name: true, code: true, hex: true, type: true, finish: true, labL: true, labA: true, labB: true, range: { select: { name: true } } },
  })
  return rows.map((r) => ({ ...r, range: r.range?.name ?? null, lab: { L: r.labL, a: r.labA, b: r.labB } }))
}

function resolve(c: Colour, paints: Row[], used: Set<string>): { paint: Row; detail: string } {
  if ('citadel' in c) {
    const named = paints
      .filter((p) => p.brandId === 'citadel' && p.name.toLowerCase() === c.citadel.toLowerCase() && !used.has(p.id))
      .sort((a, b) => rank(a.range) - rank(b.range))
    if (!named[0]) throw new Error(`No Citadel paint called "${c.citadel}"`)
    return { paint: named[0], detail: named[0].range ?? '' }
  }
  const target = hexToLab(c.tamiya)
  if (c.code) {
    const pinned = paints.find((p) => p.brandId === 'tamiya' && p.code === c.code)
    if (!pinned) throw new Error(`No Tamiya paint ${c.code}`)
    return { paint: pinned, detail: `chosen: ${c.code}, difference ${deltaE2000(target, pinned.lab).toFixed(1)}` }
  }
  const pool = paints.filter(
    (p) =>
      p.brandId === 'tamiya' &&
      p.range !== null &&
      TAMIYA_RANGES.has(p.range) &&
      p.type === 'paint' &&
      // Base white is a primer-like undercoat and the Mixing colours are bases for mixing.
      !/^(base|mixing) /i.test(p.name) &&
      (c.metallic ? p.finish === 'metallic' : p.finish !== 'metallic') &&
      !used.has(p.id),
  )
  // Prefer the asked-for finish when there is one close enough; otherwise any finish.
  const byDistance = (list: Row[]) => list.map((p) => ({ p, d: deltaE2000(target, p.lab) })).sort((a, b) => a.d - b.d)
  const all = byDistance(pool)
  const preferred = c.finish ? byDistance(pool.filter((p) => p.finish === c.finish)) : []
  const nearest = all[0]
  if (!nearest) throw new Error(`No Tamiya paint for ${c.tamiya}`)
  const best = preferred[0] && preferred[0].d <= nearest.d + 4 ? preferred[0] : nearest
  return { paint: best.p, detail: `${c.tamiya} -> ${best.p.hex}, difference ${best.d.toFixed(1)}` }
}

const rank = (range: string | null) => {
  const i = CITADEL_RANGE_ORDER.indexOf(range ?? '')
  return i === -1 ? 99 : i
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const remove = process.argv.includes('--remove')
  const database = new URL(process.env.DATABASE_URL ?? 'postgresql://unknown')
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(database.hostname)
  if (!local && !process.argv.includes('--allow-remote')) {
    throw new Error(`Refusing remote database ${database.hostname}. Re-run with --allow-remote after checking the target.`)
  }
  console.log(`Database: ${database.hostname}${dryRun ? ' (dry run)' : ''}`)

  if (remove) {
    const user = await db.user.findUnique({ where: { username: ACCOUNT.username }, select: { id: true } })
    const { count } = user ? await db.project.deleteMany({ where: { userId: user.id } }) : { count: 0 }
    console.log(`Deleted ${count} projects.`)
    return
  }

  const paints = await loadPaints()
  const plans = PROJECTS.map((spec) => ({
    spec,
    palettes: spec.palettes.map((pal) => {
      const used = new Set<string>()
      const chosen = pal.colours.map((c) => {
        const r = resolve(c, paints, used)
        used.add(r.paint.id)
        return { ...r, note: c.note }
      })
      return { name: pal.name, chosen }
    }),
  }))

  for (const plan of plans) {
    console.log(`\n${plan.spec.name}`)
    for (const pal of plan.palettes) {
      console.log(`  ${pal.name}`)
      for (const c of pal.chosen) console.log(`    ${[c.paint.code, c.paint.name].filter(Boolean).join(' ')}  (${c.detail})  ${c.note}`)
    }
  }
  if (dryRun) return

  const email = process.env.EXPLORE_ACCOUNT_EMAIL?.trim()
  if (!email) throw new Error('Set EXPLORE_ACCOUNT_EMAIL before creating the example account.')

  const user = await db.user.upsert({
    where: { username: ACCOUNT.username },
    create: { ...ACCOUNT, email, emailVerified: new Date() },
    update: {},
    select: { id: true },
  })

  // Spread the publish dates a day or so apart. The first in the list is the newest on /explore.
  const now = Date.now()
  for (const [i, plan] of plans.entries()) {
    const publishedAt = new Date(now - i * 26 * 60 * 60 * 1000)
    const existing = await db.project.findFirst({ where: { userId: user.id, name: plan.spec.name }, select: { id: true, slug: true, publishedAt: true } })
    const project = existing
      ? await db.project.update({
          where: { id: existing.id },
          data: { isPublic: true, showNotes: true, hiddenAt: null, publishedAt: existing.publishedAt ?? publishedAt, slug: existing.slug ?? projectSlug(plan.spec.name, slugTag()) },
          select: { id: true, slug: true },
        })
      : await db.project.create({
          data: { userId: user.id, name: plan.spec.name, isPublic: true, showNotes: true, publishedAt, slug: projectSlug(plan.spec.name, slugTag()), createdAt: publishedAt },
          select: { id: true, slug: true },
        })
    await db.palette.deleteMany({ where: { projectId: project.id } })
    for (const [j, pal] of plan.palettes.entries()) {
      await db.palette.create({
        data: {
          projectId: project.id,
          name: pal.name,
          paintIds: pal.chosen.map((c) => c.paint.id),
          notes: Object.fromEntries(pal.chosen.map((c) => [c.paint.id, c.note])),
          createdAt: new Date(publishedAt.getTime() + j * 1000),
        },
      })
    }
    console.log(`${existing ? 'Updated' : 'Created'} /p/${project.slug}`)
  }
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
