// Notes on the colours of a saved palette, stored as JSON { paintId: note }. Pure.

export type ColourNotes = Record<string, string>

/**
 * The notes for the given paints, read from the stored JSON. Anything that is not a non-empty
 * string, or is for a paint no longer in the palette, is left out.
 */
export function readNotes(stored: unknown, paintIds: readonly string[]): ColourNotes {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
  const notes: ColourNotes = {}
  for (const id of paintIds) {
    const note = (stored as Record<string, unknown>)[id]
    if (typeof note === 'string' && note.trim()) notes[id] = note
  }
  return notes
}

/** The notes with one changed. An empty note removes it. */
export function withNote(notes: ColourNotes, paintId: string, note: string): ColourNotes {
  const next = { ...notes }
  if (note) next[paintId] = note
  else delete next[paintId]
  return next
}
