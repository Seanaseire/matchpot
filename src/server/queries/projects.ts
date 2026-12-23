import 'server-only'

import { db } from '@/lib/db'
import { readNotes, type ColourNotes } from '@/lib/palette-notes'
import { getCatalogue, type Catalogue } from '@/server/queries/paints'

/**
 * Reads of a user's projects and saved palettes. Every query takes the owner's id and filters
 * on it, so one account can never read another's. Callers pass the id from the session.
 */

export interface SavedColour {
  id: string
  name: string
  brandName: string
  code: string | null
  hex: string
  type: string | null
  finish: string | null
}

export interface SavedPalette {
  id: string
  name: string
  harmony: string | null
  colours: SavedColour[]
  /** Paints saved earlier that are no longer in the catalogue. */
  missing: number
  /** Notes by paint id. Only read for the project page; empty elsewhere. */
  notes: ColourNotes
}

export interface ProjectWithPalettes {
  id: string
  name: string
  /** Only read for the project page. */
  description?: string | null
  updatedAt: Date
  palettes: SavedPalette[]
}

const PROJECT_SELECT = {
  id: true,
  name: true,
  updatedAt: true,
  palettes: {
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, harmony: true, paintIds: true },
  },
} as const

type Row = { id: string; name: string; harmony: string | null; paintIds: string[]; notes?: unknown }

/** A stored palette with its paints looked up in the catalogue. */
export function resolvePalette(catalogue: Catalogue, row: Row): SavedPalette {
  const colours: SavedColour[] = []
  for (const id of row.paintIds) {
    const p = catalogue.byId.get(id)
    if (p) colours.push({ id, name: p.name, brandName: p.brandName, code: p.code, hex: p.hex, type: p.type, finish: p.finish })
  }
  return {
    id: row.id,
    name: row.name,
    harmony: row.harmony,
    colours,
    missing: row.paintIds.length - colours.length,
    notes: readNotes(row.notes, colours.map((c) => c.id)),
  }
}

/** All of a user's projects, most recently changed first. */
export async function listProjects(userId: string): Promise<ProjectWithPalettes[]> {
  const [rows, catalogue] = await Promise.all([
    db.project.findMany({ where: { userId }, orderBy: { updatedAt: 'desc' }, select: PROJECT_SELECT }),
    getCatalogue(),
  ])
  return rows.map((r) => ({ ...r, palettes: r.palettes.map((p) => resolvePalette(catalogue, p)) }))
}

/** One project, or null if it does not exist or belongs to someone else. */
export async function getProject(userId: string, projectId: string): Promise<ProjectWithPalettes | null> {
  const [row, catalogue] = await Promise.all([
    // The project page is the only place notes are read.
    db.project.findFirst({
      where: { id: projectId, userId },
      select: { ...PROJECT_SELECT, description: true, palettes: { ...PROJECT_SELECT.palettes, select: { ...PROJECT_SELECT.palettes.select, notes: true } } },
    }),
    getCatalogue(),
  ])
  return row && { ...row, palettes: row.palettes.map((p) => resolvePalette(catalogue, p)) }
}

/** Project and palette names and colours, for the save and add pickers. */
export interface PickerProject {
  id: string
  name: string
  palettes: Array<{ id: string; name: string; paintIds: string[]; hexes: string[] }>
}

export async function listPickerProjects(userId: string): Promise<PickerProject[]> {
  const [rows, catalogue] = await Promise.all([
    db.project.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, palettes: { orderBy: { createdAt: 'asc' }, select: { id: true, name: true, paintIds: true } } },
    }),
    getCatalogue(),
  ])
  return rows.map((r) => ({
    ...r,
    palettes: r.palettes.map((p) => ({
      ...p,
      hexes: p.paintIds.flatMap((id) => {
        const hex = catalogue.byId.get(id)?.hex
        return hex ? [hex] : []
      }),
    })),
  }))
}

/** A palette's name and project, if the user owns it. For Save on the generator. */
export async function getOwnedPalette(userId: string, paletteId: string) {
  const row = await db.palette.findFirst({
    where: { id: paletteId, project: { userId } },
    // a bare relation select returns every column of the project; only its name is read, so the result is the same.
    select: { id: true, name: true, project: { select: { name: true } } },
  })
  return row && { id: row.id, name: row.name, projectName: row.project.name }
}
