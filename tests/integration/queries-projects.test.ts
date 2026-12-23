import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { EXPLORE_PAGE_SIZE } from '@/lib/community'
import { db } from '@/lib/db'
import { getPublicProject, getSharing, listPublicProjects } from '@/server/queries/community'
import { getOwnedPalette, getProject, listPickerProjects, listProjects } from '@/server/queries/projects'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue } from './fixtures'

const RED = 'citadel-mephiston-red'
const GREEN = 'citadel-caliban-green'
const BLUE = 'citadel-macragge-blue'

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

const colour = (id: string, name: string, hex: string, brandName = 'Citadel', code: string | null = null) => ({ id, name, brandName, code, hex, type: 'paint', finish: 'matt' })

describe('a user’s projects', () => {
  it('lists only the owner’s projects, newest change first, with paints looked up and retired ones counted', async () => {
    const me = await makeUser()
    const other = await makeUser()
    const older = await db.project.create({ data: { userId: me.id, name: 'Older', updatedAt: new Date('2024-01-01') } })
    const newer = await db.project.create({ data: { userId: me.id, name: 'Newer', updatedAt: new Date('2025-01-01') } })
    await db.project.create({ data: { userId: other.id, name: 'Theirs' } })
    await db.palette.create({ data: { projectId: newer.id, name: 'Second', paintIds: [BLUE, 'retired-paint'], createdAt: new Date('2024-02-02') } })
    await db.palette.create({ data: { projectId: newer.id, name: 'First', paintIds: [RED, GREEN], harmony: 'complementary', notes: { [RED]: 'base' }, createdAt: new Date('2024-01-01') } })

    const projects = await listProjects(me.id)
    expect(projects.map((p) => p.name)).toEqual(['Newer', 'Older'])
    expect(projects[0]!.palettes).toEqual([
      { id: expect.any(String), name: 'First', harmony: 'complementary', colours: [colour(RED, 'Mephiston Red', '#9A1115'), colour(GREEN, 'Caliban Green', '#00401F')], missing: 0, notes: {} },
      { id: expect.any(String), name: 'Second', harmony: null, colours: [colour(BLUE, 'Macragge Blue', '#0D407F')], missing: 1, notes: {} },
    ])
    expect(projects[1]).toMatchObject({ id: older.id, palettes: [] })
  })

  it('reads one project with its description and notes, only for its owner', async () => {
    const me = await makeUser()
    const other = await makeUser()
    const p = await db.project.create({ data: { userId: me.id, name: 'Cadians', description: 'Kasrkin' } })
    // Created newest first: the page must order them, not keep the order they were stored in.
    await db.palette.create({ data: { projectId: p.id, name: 'Later', paintIds: [BLUE], harmony: 'triadic', createdAt: new Date('2024-02-02') } })
    await db.palette.create({ data: { projectId: p.id, name: 'Armour', paintIds: [RED, GREEN], notes: { [RED]: 'two coats', gone: 'x' }, createdAt: new Date('2024-01-01') } })

    const project = await getProject(me.id, p.id)
    expect(project).toMatchObject({ id: p.id, name: 'Cadians', description: 'Kasrkin' })
    expect(project!.palettes.map((x) => [x.name, x.notes])).toEqual([['Armour', { [RED]: 'two coats' }], ['Later', {}]])
    expect(await getProject(other.id, p.id)).toBeNull()
    expect(await getProject(me.id, 'missing')).toBeNull()
  })

  it('lists projects and palettes for the pickers, with the colours still in the catalogue', async () => {
    const me = await makeUser()
    // The older project and the newer palette are stored first, so the order must come from the query.
    const old = await db.project.create({ data: { userId: me.id, name: 'Old', updatedAt: new Date('2024-01-01') } })
    const p = await db.project.create({ data: { userId: me.id, name: 'Cadians', updatedAt: new Date('2025-01-01') } })
    const second = await db.palette.create({ data: { projectId: p.id, name: 'Trim', paintIds: [BLUE], createdAt: new Date('2024-02-02') } })
    const palette = await db.palette.create({ data: { projectId: p.id, name: 'Armour', paintIds: [RED, 'retired-paint', GREEN], createdAt: new Date('2024-01-01') } })
    await db.project.create({ data: { userId: (await makeUser()).id, name: 'Theirs' } })
    expect(await listPickerProjects(me.id)).toEqual([
      {
        id: p.id,
        name: 'Cadians',
        palettes: [
          { id: palette.id, name: 'Armour', paintIds: [RED, 'retired-paint', GREEN], hexes: ['#9A1115', '#00401F'] },
          { id: second.id, name: 'Trim', paintIds: [BLUE], hexes: ['#0D407F'] },
        ],
      },
      { id: old.id, name: 'Old', palettes: [] },
    ])
  })

  it('reads a palette’s name and project for its owner only', async () => {
    const me = await makeUser()
    const p = await db.project.create({ data: { userId: me.id, name: 'Cadians' } })
    const palette = await db.palette.create({ data: { projectId: p.id, name: 'Armour', paintIds: [RED, GREEN] } })
    expect(await getOwnedPalette(me.id, palette.id)).toEqual({ id: palette.id, name: 'Armour', projectName: 'Cadians' })
    expect(await getOwnedPalette((await makeUser()).id, palette.id)).toBeNull()
  })
})

describe('community projects', () => {
  async function shared(userId: string, name: string, over: Partial<{ isPublic: boolean; hiddenAt: Date; publishedAt: Date; showNotes: boolean }> = {}) {
    return db.project.create({
      data: { userId, name, slug: `${name.toLowerCase().replace(/\W+/g, '-')}-abcde`, isPublic: true, publishedAt: new Date('2025-01-01'), ...over },
    })
  }

  it('lists public, unhidden projects newest first with the first palette’s colours, searched by name', async () => {
    const owner = await makeUser({ username: 'krieg_fan' })
    const a = await shared(owner.id, 'Death Korps', { publishedAt: new Date('2025-03-01') })
    await shared(owner.id, 'Cadian Shock', { publishedAt: new Date('2025-02-01') })
    await shared(owner.id, 'Private one', { isPublic: false })
    await shared(owner.id, 'Hidden one', { hiddenAt: new Date() })
    // The later palette is stored first: the card shows the earliest by date, not by storage order.
    await db.palette.create({ data: { projectId: a.id, name: 'Later', paintIds: [BLUE, RED], createdAt: new Date('2024-06-01') } })
    await db.palette.create({ data: { projectId: a.id, name: 'Coats', paintIds: [GREEN, 'retired-paint', RED], createdAt: new Date('2024-01-01') } })

    const page = await listPublicProjects({ q: '', page: 1 })
    expect(page).toEqual({
      cards: [
        { slug: 'death-korps-abcde', name: 'Death Korps', owner: 'krieg_fan', paletteCount: 2, strip: ['#00401F', '#9A1115'] },
        { slug: 'cadian-shock-abcde', name: 'Cadian Shock', owner: 'krieg_fan', paletteCount: 0, strip: [] },
      ],
      total: 2,
      pages: 1,
    })
    expect((await listPublicProjects({ q: 'KORPS', page: 1 })).cards.map((c) => c.name)).toEqual(['Death Korps'])
    expect(await listPublicProjects({ q: 'nothing like it', page: 1 })).toEqual({ cards: [], total: 0, pages: 1 })
    // Wildcards in the search are letters.
    expect((await listPublicProjects({ q: '%', page: 1 })).total).toBe(0)
    expect((await listPublicProjects({ q: 'Death_Korps', page: 1 })).total).toBe(0)
  })

  it('pages through many projects, and names an owner without a username', async () => {
    const owner = await makeUser({ username: null })
    for (let i = 0; i < EXPLORE_PAGE_SIZE + 2; i++) await shared(owner.id, `Project ${String(i).padStart(2, '0')}`, { publishedAt: new Date(2025, 0, 1 + i) })
    const first = await listPublicProjects({ q: '', page: 1 })
    const second = await listPublicProjects({ q: '', page: 2 })
    expect([first.cards.length, second.cards.length, first.pages, first.total]).toEqual([EXPLORE_PAGE_SIZE, 2, 2, EXPLORE_PAGE_SIZE + 2])
    expect(second.cards.map((c) => c.name)).toEqual(['Project 01', 'Project 00'])
    expect(first.cards[0]!.owner).toBe('someone')
  })

  it('shows a public project to anyone, with notes only when the owner shows them', async () => {
    const owner = await makeUser({ username: 'krieg_fan' })
    const p = await shared(owner.id, 'Krieg', { showNotes: true })
    await db.project.update({ where: { id: p.id }, data: { description: 'Mud and greatcoats' } })
    await db.palette.create({ data: { projectId: p.id, name: 'Trim', paintIds: [BLUE], createdAt: new Date('2024-03-03') } })
    await db.palette.create({ data: { projectId: p.id, name: 'Coats', paintIds: [GREEN, RED], notes: { [GREEN]: 'wash after' }, createdAt: new Date('2024-01-01') } })

    const seen = await getPublicProject('krieg-abcde', null)
    expect(seen).toMatchObject({ id: p.id, slug: 'krieg-abcde', name: 'Krieg', description: 'Mud and greatcoats', owner: 'krieg_fan', isOwner: false, preview: false, hidden: false })
    expect(seen!.palettes.map((x) => x.name)).toEqual(['Coats', 'Trim'])
    expect(seen!.palettes[0]).toMatchObject({ name: 'Coats', notes: { [GREEN]: 'wash after' } })
    expect((await getPublicProject('krieg-abcde', owner.id))?.isOwner).toBe(true)

    await db.project.update({ where: { id: p.id }, data: { showNotes: false } })
    expect((await getPublicProject('krieg-abcde', null))!.palettes[0]!.notes).toEqual({})
  })

  it('hides a private or hidden project from everyone but its owner, who sees a preview', async () => {
    const owner = await makeUser({ username: null })
    const p = await shared(owner.id, 'Krieg', { isPublic: false })
    expect(await getPublicProject('krieg-abcde', null)).toBeNull()
    expect(await getPublicProject('krieg-abcde', (await makeUser()).id)).toBeNull()
    expect(await getPublicProject('krieg-abcde', owner.id)).toMatchObject({ isOwner: true, preview: true, hidden: false, owner: 'someone' })

    await db.project.update({ where: { id: p.id }, data: { isPublic: true, hiddenAt: new Date() } })
    expect(await getPublicProject('krieg-abcde', null)).toBeNull()
    expect(await getPublicProject('krieg-abcde', owner.id)).toMatchObject({ preview: true, hidden: true })
    expect(await getPublicProject('no-such-slug', owner.id)).toBeNull()
  })

  it('reads sharing settings for the owner only', async () => {
    const owner = await makeUser()
    const p = await shared(owner.id, 'Krieg', { showNotes: false })
    expect(await getSharing(owner.id, p.id)).toEqual({ isPublic: true, showNotes: false, slug: 'krieg-abcde', hiddenAt: null })
    expect(await getSharing((await makeUser()).id, p.id)).toBeNull()
  })
})
