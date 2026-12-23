import { afterAll, beforeEach, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'
import { PALETTES_PER_PROJECT_MAX, PROJECTS_MAX, SAVED_MAX } from '@/lib/validations/palette'
import {
  addPaintToPalette,
  createProject,
  deletePalette,
  deleteProject,
  renamePalette,
  renameProject,
  savePalette,
  setColourNote,
  setPalettePaints,
  setProjectDescription,
  updatePalette,
} from '@/server/actions/palettes'

import { resetDatabase } from './db'
import { makeUser, seedCatalogue, signedIn, signInAs } from './fixtures'
import { revalidated } from './request'

const NOT_LOGGED_IN = { ok: false, error: 'You need to be logged in with a username to do that.' }
const NOT_FOUND = { ok: false, error: 'That could not be found. It may have been deleted.' }
const RED = 'citadel-mephiston-red'
const GREEN = 'citadel-caliban-green'
const BLUE = 'citadel-macragge-blue'
const YELLOW = 'citadel-averland-sunset'

beforeEach(async () => {
  await resetDatabase()
  await seedCatalogue()
})
afterAll(() => db.$disconnect())

/** A project with one palette, owned by `userId`. */
async function projectWithPalette(userId: string, paintIds = [RED, GREEN], notes: Record<string, string> = {}) {
  const project = await db.project.create({ data: { userId, name: 'Cadians', updatedAt: new Date('2020-01-01') } })
  const palette = await db.palette.create({ data: { projectId: project.id, name: 'Armour', paintIds, notes } })
  return { project, palette }
}

/**
 * Every action refuses a visitor who is signed out, and one signed in without a username yet,
 * before reading its input. The owner comes from the session only.
 */
describe('without a full account', () => {
  const calls: Array<[string, () => Promise<unknown>]> = [
    ['createProject', () => createProject('A')],
    ['renameProject', () => renameProject({ id: 'x', name: 'A' })],
    ['setProjectDescription', () => setProjectDescription({ id: 'x', description: 'A' })],
    ['deleteProject', () => deleteProject({ id: 'x' })],
    ['savePalette', () => savePalette({ name: 'A', paintIds: [RED, GREEN], harmony: null, to: { newProjectName: 'P' } })],
    ['updatePalette', () => updatePalette({ id: 'x', name: 'A', paintIds: [RED, GREEN], harmony: null })],
    ['addPaintToPalette', () => addPaintToPalette({ paintId: RED, to: { paletteId: 'x' } })],
    ['renamePalette', () => renamePalette({ id: 'x', name: 'A' })],
    ['setPalettePaints', () => setPalettePaints({ id: 'x', paintIds: [RED, GREEN] })],
    ['setColourNote', () => setColourNote({ paletteId: 'x', paintId: RED, note: 'n' })],
    ['deletePalette', () => deletePalette({ id: 'x' })],
  ]

  it.each(calls)('%s refuses a visitor who is not logged in', async (_name, call) => {
    await signInAs(null)
    expect(await call()).toEqual(NOT_LOGGED_IN)
    expect(await db.project.count()).toBe(0)
  })

  it.each(calls)('%s refuses an account with no username yet', async (_name, call) => {
    await signedIn({ username: null })
    expect(await call()).toEqual(NOT_LOGGED_IN)
    expect(await db.project.count()).toBe(0)
    expect(revalidated()).toEqual([])
  })
})

describe('projects', () => {
  it('creates a project for the caller, with a tidied name', async () => {
    const me = await signedIn()
    const r = await createProject('  Death   Korps ')
    expect(r.ok).toBe(true)
    const project = await db.project.findFirstOrThrow({ where: { userId: me.id } })
    expect(r).toEqual({ ok: true, data: { id: project.id } })
    expect(project.name).toBe('Death Korps')
    expect(revalidated()).toEqual([['/projects']])
  })

  it('counts only the callers own projects against the limit', async () => {
    const me = await signedIn()
    const other = await makeUser()
    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX }, (_, i) => ({ userId: other.id, name: `P${i}` })) })
    expect(await createProject('Mine')).toMatchObject({ ok: true })
    expect(await db.project.count({ where: { userId: me.id } })).toBe(1)
    expect(await savePalette({ name: 'A', paintIds: [RED, GREEN], harmony: null, to: { newProjectName: 'Second' } })).toMatchObject({ ok: true })
    expect(await db.project.count({ where: { userId: me.id } })).toBe(2)
  })

  it('refuses a bad name and the project limit', async () => {
    const me = await signedIn()
    expect(await createProject('  ')).toEqual({ ok: false, error: 'Give the project a name.' })
    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX }, (_, i) => ({ userId: me.id, name: `P${i}` })) })
    expect(await createProject('One more')).toEqual({ ok: false, error: `You can have at most ${PROJECTS_MAX} projects.` })
    expect(await db.project.count()).toBe(PROJECTS_MAX)
  })

  it('serialises concurrent project creation at the account limit', async () => {
    const me = await signedIn()
    await db.project.createMany({ data: Array.from({ length: PROJECTS_MAX - 1 }, (_, i) => ({ userId: me.id, name: `P${i}` })) })
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => createProject(`Concurrent ${i}`)))
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(await db.project.count({ where: { userId: me.id } })).toBe(PROJECTS_MAX)
  })

  it('renames, describes and deletes only the caller’s own project', async () => {
    const me = await signedIn()
    const other = await makeUser()
    const mine = await projectWithPalette(me.id)
    const theirs = await projectWithPalette(other.id)

    expect(await renameProject({ id: mine.project.id, name: ' New  name ' })).toEqual({ ok: true, data: undefined })
    expect(await setProjectDescription({ id: mine.project.id, description: 'Line one\r\nLine two  ' })).toEqual({ ok: true, data: undefined })
    const after = await db.project.findUniqueOrThrow({ where: { id: mine.project.id } })
    expect(after).toMatchObject({ name: 'New name', description: 'Line one\nLine two' })
    expect(revalidated()).toEqual([['/projects'], [`/projects/${mine.project.id}`], ['/projects'], [`/projects/${mine.project.id}`]])

    // Another user's project is "not found", and unchanged.
    expect(await renameProject({ id: theirs.project.id, name: 'Mine now' })).toEqual(NOT_FOUND)
    expect(await setProjectDescription({ id: theirs.project.id, description: 'x' })).toEqual(NOT_FOUND)
    expect(await deleteProject({ id: theirs.project.id })).toEqual(NOT_FOUND)
    expect(await db.project.findUniqueOrThrow({ where: { id: theirs.project.id } })).toMatchObject({ name: 'Cadians', description: null })

    expect(await setProjectDescription({ id: mine.project.id, description: '   ' })).toEqual({ ok: true, data: undefined })
    expect((await db.project.findUniqueOrThrow({ where: { id: mine.project.id } })).description).toBeNull()

    expect(await deleteProject({ id: mine.project.id })).toEqual({ ok: true, data: undefined })
    expect(await db.project.findUnique({ where: { id: mine.project.id } })).toBeNull()
    expect(await db.palette.count({ where: { projectId: mine.project.id } })).toBe(0)
    expect(await db.palette.count({ where: { projectId: theirs.project.id } })).toBe(1)
  })

  it('refreshes the projects list and the deleted project page after a delete', async () => {
    const me = await signedIn()
    const { project } = await projectWithPalette(me.id)
    expect(await deleteProject({ id: project.id })).toEqual({ ok: true, data: undefined })
    expect(revalidated()).toEqual([['/projects'], [`/projects/${project.id}`]])
  })

  it('validates rename, description and delete input', async () => {
    const me = await signedIn()
    const { project } = await projectWithPalette(me.id)
    expect(await renameProject({ id: '', name: 'A' })).toMatchObject({ ok: false })
    expect(await renameProject({ id: project.id, name: ' ' })).toEqual({ ok: false, error: 'Give the project a name.' })
    expect(await setProjectDescription({ id: project.id, description: 'x'.repeat(2001) })).toEqual({ ok: false, error: 'Keep the description to 2000 characters or fewer.' })
    expect(await deleteProject({ id: '' })).toMatchObject({ ok: false })
    expect(await db.project.count()).toBe(1)
  })
})

describe('savePalette', () => {
  it('saves to a new project', async () => {
    const me = await signedIn()
    const r = await savePalette({ name: 'Armour', paintIds: [RED, GREEN], harmony: 'complementary', to: { newProjectName: 'Cadians' } })
    const project = await db.project.findFirstOrThrow({ where: { userId: me.id } })
    const palette = await db.palette.findFirstOrThrow({ where: { projectId: project.id } })
    expect(r).toEqual({ ok: true, data: { projectId: project.id, projectName: 'Cadians', paletteId: palette.id } })
    expect(palette).toMatchObject({ name: 'Armour', paintIds: [RED, GREEN], harmony: 'complementary' })
    expect(revalidated()).toEqual([['/projects'], [`/projects/${project.id}`]])
  })

  it('saves to an existing project of the caller’s, and moves it to the top', async () => {
    const me = await signedIn()
    const { project } = await projectWithPalette(me.id)
    const r = await savePalette({ name: 'Cloth', paintIds: [BLUE, YELLOW], harmony: null, to: { projectId: project.id } })
    expect(r).toMatchObject({ ok: true, data: { projectId: project.id, projectName: 'Cadians' } })
    expect(await db.palette.count({ where: { projectId: project.id } })).toBe(2)
    const touched = await db.project.findUniqueOrThrow({ where: { id: project.id } })
    expect(touched.updatedAt.getTime()).toBeGreaterThan(new Date('2020-01-01').getTime())
  })

  /**
   * The touch has to use the time of the write. Building the date once, where the action module
   * is loaded, would stamp every project with the time the server started: a test comparing
   * against a date years back, or even against "roughly now", would still pass. Two writes a
   * moment apart catch it, because a frozen date gives both the same stamp.
   */
  it('stamps the project with the time of each write, on every path that touches it', async () => {
    const me = await signedIn()
    const paths: Array<[string, (paletteId: string, projectId: string) => Promise<unknown>]> = [
      ['savePalette', (_, projectId) => savePalette({ name: `Cloth ${Math.random()}`, paintIds: [BLUE, YELLOW], harmony: null, to: { projectId } })],
      ['updatePalette', (paletteId) => updatePalette({ id: paletteId, name: 'Armour', paintIds: [BLUE, YELLOW], harmony: null })],
      ['setPalettePaints', (paletteId) => setPalettePaints({ id: paletteId, paintIds: [GREEN, RED] })],
      ['renamePalette', (paletteId) => renamePalette({ id: paletteId, name: `Armour ${Math.random()}` })],
      ['setColourNote', (paletteId) => setColourNote({ paletteId, paintId: RED, note: `Note ${Math.random()}` })],
    ]
    for (const [name, run] of paths) {
      const { project, palette } = await projectWithPalette(me.id)
      await run(palette.id, project.id)
      const first = (await db.project.findUniqueOrThrow({ where: { id: project.id } })).updatedAt
      await new Promise((resolve) => setTimeout(resolve, 10))
      await run(palette.id, project.id)
      const second = (await db.project.findUniqueOrThrow({ where: { id: project.id } })).updatedAt
      expect(second.getTime(), name).toBeGreaterThan(first.getTime())
    }
  })

  /** Deleting a palette changes the project's contents too, so it counts as a change to it. */
  it('stamps the project when a palette is deleted', async () => {
    const me = await signedIn()
    const { project, palette } = await projectWithPalette(me.id)
    await deletePalette({ id: palette.id })
    const touched = await db.project.findUniqueOrThrow({ where: { id: project.id } })
    expect(touched.updatedAt.getTime()).toBeGreaterThan(new Date('2020-01-01').getTime())
    expect(await db.palette.count({ where: { projectId: project.id } })).toBe(0)
  })

  it('adds a paint and stamps the project with the time of that write', async () => {
    const me = await signedIn()
    const { project, palette } = await projectWithPalette(me.id)
    await addPaintToPalette({ paintId: BLUE, to: { paletteId: palette.id } })
    const first = (await db.project.findUniqueOrThrow({ where: { id: project.id } })).updatedAt
    await new Promise((resolve) => setTimeout(resolve, 10))
    await addPaintToPalette({ paintId: YELLOW, to: { paletteId: palette.id } })
    const second = (await db.project.findUniqueOrThrow({ where: { id: project.id } })).updatedAt
    expect(second.getTime()).toBeGreaterThan(first.getTime())
  })

  it('serialises concurrent saves at the palettes-per-project limit', async () => {
    const me = await signedIn()
    const project = await db.project.create({ data: { userId: me.id, name: 'Full soon' } })
    await db.palette.createMany({
      data: Array.from({ length: PALETTES_PER_PROJECT_MAX - 1 }, (_, i) => ({ projectId: project.id, name: `P${i}`, paintIds: [RED, GREEN] })),
    })
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => savePalette({ name: `Concurrent ${i}`, paintIds: [BLUE, YELLOW], harmony: null, to: { projectId: project.id } })),
    )
    expect(results.filter((result) => result.ok)).toHaveLength(1)
    expect(await db.palette.count({ where: { projectId: project.id } })).toBe(PALETTES_PER_PROJECT_MAX)
  })

  it('refuses another user’s project, a full project, an unknown paint and bad input', async () => {
    const me = await signedIn()
    const other = await makeUser()
    const theirs = await projectWithPalette(other.id)
    const input = { name: 'Cloth', paintIds: [BLUE, YELLOW], harmony: null }
    expect(await savePalette({ ...input, to: { projectId: theirs.project.id } })).toEqual(NOT_FOUND)

    const { project } = await projectWithPalette(me.id)
    await db.palette.createMany({ data: Array.from({ length: PALETTES_PER_PROJECT_MAX - 1 }, (_, i) => ({ projectId: project.id, name: `P${i}`, paintIds: [RED, GREEN] })) })
    expect(await savePalette({ ...input, to: { projectId: project.id } })).toEqual({ ok: false, error: `A project can hold at most ${PALETTES_PER_PROJECT_MAX} palettes.` })

    expect(await savePalette({ ...input, paintIds: [BLUE, 'not-a-paint'], to: { newProjectName: 'New' } })).toEqual({ ok: false, error: 'A colour in this palette is not in the catalogue.' })
    expect(await savePalette({ ...input, paintIds: [BLUE], to: { newProjectName: 'New' } })).toEqual({ ok: false, error: 'A palette needs at least 2 colours.' })
    expect(await savePalette({ ...input, harmony: 'not-a-harmony', to: { newProjectName: 'New' } })).toMatchObject({ ok: false })
    expect(await db.project.count({ where: { userId: me.id } })).toBe(1)
    expect(await db.palette.count({ where: { projectId: theirs.project.id } })).toBe(1)
  })
})

describe('updatePalette', () => {
  it('replaces the caller’s palette and keeps notes only on colours still in it', async () => {
    const me = await signedIn()
    const { project, palette } = await projectWithPalette(me.id, [RED, GREEN], { [RED]: 'base coat', [GREEN]: 'cloak' })
    const r = await updatePalette({ id: palette.id, name: 'Armour 2', paintIds: [RED, BLUE], harmony: 'analogous' })
    expect(r).toEqual({ ok: true, data: { projectId: project.id, projectName: 'Cadians', paletteId: palette.id } })
    expect(await db.palette.findUniqueOrThrow({ where: { id: palette.id } })).toMatchObject({
      name: 'Armour 2',
      paintIds: [RED, BLUE],
      harmony: 'analogous',
      notes: { [RED]: 'base coat' },
    })
    expect(revalidated()).toEqual([['/projects'], [`/projects/${project.id}`]])
  })

  it('refuses another user’s palette, unknown paints and bad input', async () => {
    await signedIn()
    const other = await makeUser()
    const theirs = await projectWithPalette(other.id)
    expect(await updatePalette({ id: theirs.palette.id, name: 'Mine', paintIds: [RED, BLUE], harmony: null })).toEqual(NOT_FOUND)
    expect(await updatePalette({ id: theirs.palette.id, name: 'Mine', paintIds: [RED, 'gone'], harmony: null })).toEqual({ ok: false, error: 'A colour in this palette is not in the catalogue.' })
    expect(await updatePalette({ id: theirs.palette.id, name: '', paintIds: [RED, BLUE], harmony: null })).toEqual({ ok: false, error: 'Give the palette a name.' })
    expect(await db.palette.findUniqueOrThrow({ where: { id: theirs.palette.id } })).toMatchObject({ name: 'Armour', paintIds: [RED, GREEN] })
  })
})

describe('addPaintToPalette', () => {
  it('adds a paint to the end of the caller’s palette', async () => {
    const me = await signedIn()
    const { project, palette } = await projectWithPalette(me.id)
    expect(await addPaintToPalette({ paintId: BLUE, to: { paletteId: palette.id } })).toEqual({ ok: true, data: { projectId: project.id, paletteName: 'Armour' } })
    expect((await db.palette.findUniqueOrThrow({ where: { id: palette.id } })).paintIds).toEqual([RED, GREEN, BLUE])
    expect(revalidated()).toEqual([['/projects'], [`/projects/${project.id}`]])
  })

  it('refuses a paint already there, a full palette, another user’s palette and an unknown paint', async () => {
    const me = await signedIn()
    const { palette } = await projectWithPalette(me.id)
    expect(await addPaintToPalette({ paintId: RED, to: { paletteId: palette.id } })).toEqual({ ok: false, error: 'Armour already has this paint.' })

    const ten = Array.from({ length: SAVED_MAX }, (_, i) => `paint-${i}`)
    const full = await projectWithPalette(me.id, ten)
    expect(await addPaintToPalette({ paintId: BLUE, to: { paletteId: full.palette.id } })).toEqual({ ok: false, error: `Armour is full (${SAVED_MAX} colours).` })

    const other = await makeUser()
    const theirs = await projectWithPalette(other.id)
    expect(await addPaintToPalette({ paintId: BLUE, to: { paletteId: theirs.palette.id } })).toEqual(NOT_FOUND)
    expect(await addPaintToPalette({ paintId: 'no-such-paint', to: { paletteId: palette.id } })).toEqual({ ok: false, error: 'That paint is not in the catalogue.' })
    expect(await addPaintToPalette({ paintId: 'Bad Id', to: { paletteId: palette.id } })).toEqual({ ok: false, error: 'Unknown paint.' })
    expect((await db.palette.findUniqueOrThrow({ where: { id: theirs.palette.id } })).paintIds).toEqual([RED, GREEN])
  })

  it('starts a new palette with the paint and its complementary colour, in a new or existing project', async () => {
    const me = await signedIn()
    const r = await addPaintToPalette({ paintId: RED, to: { name: 'Red and friend', in: { newProjectName: 'Studies' } } })
    const project = await db.project.findFirstOrThrow({ where: { userId: me.id } })
    expect(r).toEqual({ ok: true, data: { projectId: project.id, paletteName: 'Red and friend' } })
    const palette = await db.palette.findFirstOrThrow({ where: { projectId: project.id } })
    expect(palette.paintIds).toHaveLength(2)
    expect(palette.paintIds[0]).toBe(RED)
    expect(palette.paintIds[1]).not.toBe(RED)
    expect(palette.harmony).toBe('complementary')
    expect(revalidated()).toEqual([['/projects'], [`/projects/${project.id}`]])

    expect(await addPaintToPalette({ paintId: BLUE, to: { name: 'Blue', in: { projectId: project.id } } })).toMatchObject({ ok: true })
    expect(await db.palette.count({ where: { projectId: project.id } })).toBe(2)
  })

  it('refuses a new palette when no second colour exists, or the project is not the caller’s', async () => {
    await signedIn()
    const other = await makeUser()
    const theirs = await projectWithPalette(other.id)
    expect(await addPaintToPalette({ paintId: RED, to: { name: 'X', in: { projectId: theirs.project.id } } })).toEqual(NOT_FOUND)

    await resetDatabase()
    await seedCatalogue([{ id: 'citadel-only', brandId: 'citadel', name: 'Only', hex: '#808080', type: 'paint', finish: 'matt' }])
    await signedIn()
    expect(await addPaintToPalette({ paintId: 'citadel-only', to: { name: 'X', in: { newProjectName: 'P' } } })).toEqual({ ok: false, error: 'No second colour could be found for this paint.' })
    expect(await db.project.count()).toBe(0)
  })
})

describe('renamePalette, setPalettePaints, setColourNote and deletePalette', () => {
  it('change only the caller’s palette', async () => {
    const me = await signedIn()
    const other = await makeUser()
    const { project, palette } = await projectWithPalette(me.id, [RED, GREEN], { [GREEN]: 'cloak' })
    const theirs = await projectWithPalette(other.id)

    expect(await renamePalette({ id: palette.id, name: '  Cloth ' })).toEqual({ ok: true, data: undefined })
    expect(await setColourNote({ paletteId: palette.id, paintId: RED, note: '  two thin coats ' })).toEqual({ ok: true, data: undefined })
    expect((await db.palette.findUniqueOrThrow({ where: { id: palette.id } })).notes).toEqual({ [RED]: 'two thin coats', [GREEN]: 'cloak' })
    expect(await setColourNote({ paletteId: palette.id, paintId: RED, note: '' })).toEqual({ ok: true, data: undefined })
    expect(await setPalettePaints({ id: palette.id, paintIds: [BLUE, RED] })).toEqual({ ok: true, data: undefined })
    expect(await db.palette.findUniqueOrThrow({ where: { id: palette.id } })).toMatchObject({ name: 'Cloth', paintIds: [BLUE, RED], notes: {} })
    expect(revalidated()).toHaveLength(8)
    expect(revalidated().every(([p]) => p === '/projects' || p === `/projects/${project.id}`)).toBe(true)

    for (const call of [
      () => renamePalette({ id: theirs.palette.id, name: 'Mine' }),
      () => setPalettePaints({ id: theirs.palette.id, paintIds: [BLUE, RED] }),
      () => setColourNote({ paletteId: theirs.palette.id, paintId: RED, note: 'mine' }),
      () => deletePalette({ id: theirs.palette.id }),
    ]) {
      expect(await call()).toEqual(NOT_FOUND)
    }
    expect(await db.palette.findUniqueOrThrow({ where: { id: theirs.palette.id } })).toMatchObject({ name: 'Armour', paintIds: [RED, GREEN], notes: {} })

    expect(await deletePalette({ id: palette.id })).toEqual({ ok: true, data: undefined })
    expect(revalidated().slice(8)).toEqual([['/projects'], [`/projects/${project.id}`]])
    expect(await db.palette.findUnique({ where: { id: palette.id } })).toBeNull()
    expect(await db.project.findUnique({ where: { id: project.id } })).not.toBeNull()
  })

  it('validate their input', async () => {
    const me = await signedIn()
    const { palette } = await projectWithPalette(me.id)
    expect(await renamePalette({ id: '', name: 'A' })).toMatchObject({ ok: false })
    expect(await renamePalette({ id: palette.id, name: ' ' })).toEqual({ ok: false, error: 'Give the palette a name.' })
    expect(await setPalettePaints({ id: palette.id, paintIds: [RED, RED] })).toEqual({ ok: false, error: 'A colour is in the palette twice.' })
    expect(await setPalettePaints({ id: palette.id, paintIds: [RED, 'unknown-paint'] })).toEqual({ ok: false, error: 'A colour is not in the catalogue.' })
    expect(await setColourNote({ paletteId: palette.id, paintId: RED, note: 'x'.repeat(251) })).toEqual({ ok: false, error: 'Keep the note to 250 characters or fewer.' })
    expect(await setColourNote({ paletteId: palette.id, paintId: BLUE, note: 'x' })).toEqual({ ok: false, error: 'That colour is no longer in this palette.' })
    expect(await deletePalette({ id: '' })).toMatchObject({ ok: false })
    expect(await db.palette.findUniqueOrThrow({ where: { id: palette.id } })).toMatchObject({ name: 'Armour', paintIds: [RED, GREEN], notes: {} })
  })

  it('keep paints that are no longer in the catalogue when only reordering', async () => {
    const me = await signedIn()
    const { palette } = await projectWithPalette(me.id, [RED, 'retired-paint'])
    expect(await setPalettePaints({ id: palette.id, paintIds: ['retired-paint', RED] })).toEqual({ ok: true, data: undefined })
  })
})
