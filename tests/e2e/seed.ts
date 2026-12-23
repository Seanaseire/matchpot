// Fills the end-to-end database with what every page needs: a small catalogue, a member with
// a project, a public project, a collection and a submission, a new account and an admin, each
// with a session. Run by serve.mjs before the server starts. Empties the database first.

import { PrismaClient } from '@prisma/client'

import { hexToLab } from '../../src/lib/colour/convert'
import { ADMIN, MEMBER, NEW_ACCOUNT, PAINT_ID, PROJECT_ID, PUBLIC_SLUG, SESSIONS } from './state'

const db = new PrismaClient()

const PAINTS = [
  { id: PAINT_ID, brandId: 'citadel', name: 'Mephiston Red', hex: '#9A1115', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-caliban-green', brandId: 'citadel', name: 'Caliban Green', hex: '#00401F', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-macragge-blue', brandId: 'citadel', name: 'Macragge Blue', hex: '#0D407F', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-averland-sunset', brandId: 'citadel', name: 'Averland Sunset', hex: '#FBB81C', range: 'Base', type: 'paint', finish: 'matt' },
  { id: 'citadel-nuln-oil', brandId: 'citadel', name: 'Nuln Oil', hex: '#14100E', range: 'Shade', type: 'wash', finish: 'gloss' },
  { id: 'vallejo-70-957', brandId: 'vallejo', name: 'Flat Red', hex: '#9B1B1E', code: '70.957', range: 'Model Color', type: 'paint', finish: 'matt' },
  { id: 'vallejo-70-891', brandId: 'vallejo', name: 'Intermediate Green', hex: '#2B6E3C', code: '70.891', range: 'Model Color', type: 'paint', finish: 'matt' },
  { id: 'vallejo-70-899', brandId: 'vallejo', name: 'Dark Prussian Blue', hex: '#1D3A55', code: '70.899', range: 'Model Color', type: 'paint', finish: 'matt' },
  { id: 'vallejo-70-948', brandId: 'vallejo', name: 'Golden Yellow', hex: '#F2B705', code: '70.948', range: 'Model Color', type: 'paint', finish: 'matt' },
  { id: 'vallejo-70-950', brandId: 'vallejo', name: 'Black', hex: '#1B1B1B', code: '70.950', range: 'Model Color', type: 'paint', finish: 'matt' },
]

async function main() {
  const tables = await db.$queryRaw<Array<{ tablename: string }>>`
    select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`
  await db.$executeRawUnsafe(`truncate table ${tables.map((t) => `"public"."${t.tablename}"`).join(', ')} restart identity cascade`)

  await db.brand.createMany({ data: [{ id: 'citadel', name: 'Citadel', aliases: ['Games Workshop'] }, { id: 'vallejo', name: 'Vallejo' }] })
  const ranges = new Map<string, number>()
  for (const p of PAINTS) {
    const key = `${p.brandId}|${p.range}`
    if (!ranges.has(key)) ranges.set(key, (await db.range.create({ data: { brandId: p.brandId, name: p.range } })).id)
  }
  await db.paint.createMany({
    data: PAINTS.map((p) => {
      const lab = hexToLab(p.hex)
      return { id: p.id, brandId: p.brandId, rangeId: ranges.get(`${p.brandId}|${p.range}`)!, name: p.name, code: p.code ?? null, hex: p.hex, labL: lab.L, labA: lab.a, labB: lab.b, type: p.type, finish: p.finish, containers: ['pot'], source: 'e2e' }
    }),
  })

  const expires = new Date(Date.now() + 7 * 86_400_000)
  await db.user.create({ data: { ...MEMBER, sessions: { create: { sessionToken: SESSIONS.member, expires } } } })
  await db.user.create({ data: { ...NEW_ACCOUNT, sessions: { create: { sessionToken: SESSIONS.new, expires } } } })
  await db.user.create({ data: { ...ADMIN, role: 'ADMIN', sessions: { create: { sessionToken: SESSIONS.admin, expires } } } })

  await db.project.create({
    data: {
      id: PROJECT_ID,
      userId: MEMBER.id,
      name: 'Cadians',
      description: 'Kasrkin with green armour.',
      palettes: { create: { name: 'Armour', paintIds: [PAINT_ID, 'citadel-caliban-green', 'citadel-macragge-blue'], harmony: 'triadic', notes: { 'citadel-caliban-green': 'Two thin coats' } } },
    },
  })
  const shared = await db.project.create({
    data: {
      userId: MEMBER.id,
      name: 'Death Korps',
      slug: PUBLIC_SLUG,
      isPublic: true,
      publishedAt: new Date(),
      palettes: { create: { name: 'Greatcoats', paintIds: ['vallejo-70-891', 'vallejo-70-950'] } },
    },
  })
  await db.collectionItem.createMany({ data: [PAINT_ID, 'vallejo-70-957'].map((paintId) => ({ userId: MEMBER.id, paintId })) })
  await db.paintSubmission.create({ data: { userId: MEMBER.id, brandId: 'citadel', name: 'Kantor Blue', hex: '#02134E', range: 'Base', note: 'From the website' } })
  await db.report.create({ data: { projectId: shared.id, reporterId: ADMIN.id, reason: 'Checking the queue' } })
  await db.paintReport.create({ data: { paintId: PAINT_ID, reporterId: MEMBER.id, issue: 'too-dark' } })
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e)
    await db.$disconnect()
    process.exit(1)
  })
