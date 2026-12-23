'use server'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'

import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { paintReportSchema, type PaintReportInput } from '@/lib/paint-report'
import { OPEN_REPORTS_MAX } from '@/lib/report-limits'
import type { ActionResult } from '@/server/actions/user'
import { lockAccount } from '@/server/db-locks'
import { currentClientAddress, RATE_LIMITS, rateLimitMessage, takeRateLimits } from '@/server/rate-limit'
import { getCatalogue } from '@/server/queries/paints'

/** Reports that a paint's colour looks wrong. Needs an account; one open report per person per paint. */
export async function reportPaint(input: PaintReportInput): Promise<ActionResult> {
  const session = await auth()
  const userId = session?.user.id && session.user.username ? session.user.id : null
  if (!userId) return { ok: false, error: 'You need to be logged in with a username to report a colour.' }

  const parsed = paintReportSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message }
  const { paintId, issue, suggestedHex, note } = parsed.data
  if (!(await getCatalogue()).byId.has(paintId)) return { ok: false, error: 'That paint is not in the catalogue.' }

  const accountRule = RATE_LIMITS.reportAccount
  const ipRule = RATE_LIMITS.reportIp
  const limited = await takeRateLimits([
    { scope: 'report-paint:account', identity: userId, ...accountRule },
    { scope: 'report-paint:ip', identity: await currentClientAddress(), ...ipRule },
  ])
  if (!limited.allowed) return { ok: false, error: rateLimitMessage(limited) }

  let result: { ok: true } | { ok: false; error: string }
  try {
    result = await db.$transaction(async (tx) => {
      await lockAccount(tx, userId)
      const duplicate = await tx.paintReport.findFirst({ where: { paintId, reporterId: userId, status: 'OPEN' }, select: { id: true } })
      if (duplicate) return { ok: false as const, error: 'You have already reported this colour. A moderator will look at it.' }
      const [projectReports, paintReports] = await Promise.all([
        tx.report.count({ where: { reporterId: userId, status: 'OPEN' } }),
        tx.paintReport.count({ where: { reporterId: userId, status: 'OPEN' } }),
      ])
      if (projectReports + paintReports >= OPEN_REPORTS_MAX) {
        return { ok: false as const, error: `You can have at most ${OPEN_REPORTS_MAX} reports waiting for review.` }
      }
      await tx.paintReport.create({ data: { paintId, reporterId: userId, issue, suggestedHex, note } })
      return { ok: true as const }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, error: 'You have already reported this colour. A moderator will look at it.' }
    }
    throw error
  }
  if (!result.ok) return result
  revalidatePath('/admin', 'layout')
  return { ok: true, data: undefined }
}
