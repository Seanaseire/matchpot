// Reports that a paint's colour looks wrong, from the flag on paint pages. Pure.

import { z } from 'zod'

import { normaliseHex } from './colour/convert'

export const PAINT_ISSUES = ['too-light', 'too-dark', 'wrong-colour', 'other'] as const
export type PaintIssue = (typeof PAINT_ISSUES)[number]

export const PAINT_ISSUE_LABELS: Record<PaintIssue, string> = {
  'too-light': 'Too light',
  'too-dark': 'Too dark',
  'wrong-colour': 'Wrong colour',
  other: 'Something else',
}

export const PAINT_REPORT_NOTE_MAX = 500

export const paintReportSchema = z
  .object({
    paintId: z.string().min(1).max(120),
    issue: z.enum(PAINT_ISSUES, { error: 'Choose what looks wrong.' }),
    // Optional. A colour picker or typed hex; anything else is refused rather than dropped.
    suggestedHex: z
      .string()
      .optional()
      .transform((s, ctx) => {
        if (!s || s.trim() === '' || s.trim() === '#') return null
        const hex = normaliseHex(s)
        if (!hex) ctx.addIssue({ code: 'custom', message: 'Enter the colour as a hex code, for example #960C09.' })
        return hex
      }),
    note: z
      .string()
      .optional()
      .transform((s) => s?.trim() || null)
      .pipe(z.string().max(PAINT_REPORT_NOTE_MAX, `Keep the note to ${PAINT_REPORT_NOTE_MAX} characters or fewer.`).nullable()),
  })
  .refine((r) => r.issue !== 'other' || (r.note?.length ?? 0) >= 3, { message: 'Say briefly what looks wrong.', path: ['note'] })

export type PaintReportInput = z.input<typeof paintReportSchema>
