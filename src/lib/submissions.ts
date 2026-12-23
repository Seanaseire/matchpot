// Paint submissions from users. Pure.

import { z } from 'zod'

import { normaliseHex } from './colour/convert'
import { FINISHES, PAINT_TYPES } from './attributes'

export const SUBMISSION_NOTE_MAX = 500
/** Pending submissions one account can have at a time. */
export const PENDING_MAX = 20

const text = (max: number, message: string) =>
  z
    .string()
    .transform((s) => s.trim().replace(/\s+/g, ' '))
    .pipe(z.string().max(max, message))

const optional = (max: number, message: string) =>
  text(max, message).transform((s) => (s === '' ? null : s))

export const BRAND_NAME_MAX = 40

export const submissionSchema = z
  .object({
    /** Empty when the brand is new. */
    brandId: z
      .string()
      .max(40)
      .default('')
      .transform((s) => s.trim() || null),
    /** A brand not in the list, by name. Ignored when brandId is set. */
    newBrand: optional(BRAND_NAME_MAX, `Keep the brand to ${BRAND_NAME_MAX} characters or fewer.`).optional().transform((s) => s ?? null),
    name: text(80, 'Keep the name to 80 characters or fewer.').pipe(z.string().min(1, 'Give the paint its name.')),
    code: optional(30, 'Keep the code to 30 characters or fewer.'),
    range: optional(60, 'Keep the range to 60 characters or fewer.'),
    hex: z
      .string()
      .transform((s) => normaliseHex(s))
      .refine((h): h is string => h !== null, 'Enter the colour as a hex value, for example #960C09.'),
    type: z.enum(PAINT_TYPES).nullable(),
    finish: z.enum(FINISHES).nullable(),
    note: optional(SUBMISSION_NOTE_MAX, `Keep the note to ${SUBMISSION_NOTE_MAX} characters or fewer.`),
  })
  .transform((s) => (s.brandId ? { ...s, newBrand: null } : s))
  .refine((s) => s.brandId !== null || s.newBrand !== null, { message: 'Choose a brand, or give the name of a new one.', path: ['brandId'] })
  .refine((s) => s.brandId !== null || idSlug(s.newBrand ?? '') !== '', { message: 'The brand name needs letters or numbers.', path: ['newBrand'] })

export type SubmissionInput = z.input<typeof submissionSchema>
export type Submission = z.output<typeof submissionSchema>

/** Same result as scripts/lib/raw.ts, so submitted paints get ids like imported ones. The first replace leaves at most one dash at each end, hence no + in the second. */
export const idSlug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** A free paint id: brand and code (or name), then the range, then a number if still taken. */
export function paintIdFor(p: { brandId: string; code: string | null; name: string; range: string | null }, taken: (id: string) => boolean): string {
  const base = `${p.brandId}-${idSlug(p.code ?? p.name)}`
  let id = taken(base) ? `${base}-${idSlug(p.range ?? 'x')}` : base
  for (let n = 2; taken(id); n++) id = `${base}-${n}`
  return id
}

/** Two names or codes are the same paint if they match ignoring case, spaces and punctuation. */
const key = (s: string) => idSlug(s).replace(/-/g, '')
export const sameKey = (a: string | null, b: string | null) => a !== null && b !== null && key(a) !== '' && key(a) === key(b)

/**
 * The brand a typed name means, if it is already in the catalogue, ignoring case and punctuation:
 * by name or id first, then by alias when only one brand has it ("Games Workshop" is both Citadel
 * and Tone Pro, so it matches neither).
 */
export function knownBrand<B extends { id: string; name: string; aliases?: readonly string[] }>(brands: readonly B[], name: string): B | undefined {
  const direct = brands.find((b) => sameKey(b.id, name) || sameKey(b.name, name))
  if (direct) return direct
  const byAlias = brands.filter((b) => (b.aliases ?? []).some((a) => sameKey(a, name)))
  return byAlias.length === 1 ? byAlias[0] : undefined
}
