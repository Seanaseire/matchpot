'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'

import { BUTTON, ERROR, FIELD, LABEL, PRIMARY } from '@/components/button-styles'
import { FlagIcon, IconButton, IconLink } from '@/components/IconButton'
import { Modal } from '@/components/Modal'
import { REPORT_MAX } from '@/lib/community'
import { copyProject, reportProject } from '@/server/actions/community'

type Viewer = 'guest' | 'incomplete' | 'account'

const loginHref = (viewer: Viewer) => (viewer === 'incomplete' ? '/welcome' : '/login')

/** "Save a copy" on a public project: copies it into the viewer's projects and opens it. */
export function CopyProjectButton({ slug, viewer }: { slug: string; viewer: Viewer }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  if (viewer !== 'account') {
    return (
      <Link href={loginHref(viewer)} className={PRIMARY} title="Log in to save a copy">
        Save a copy
      </Link>
    )
  }
  return (
    <>
      <button
        type="button"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await copyProject({ slug })
            if (result.ok) router.push(`/projects/${result.data.id}`)
            else setError(result.error)
          })
        }
        className={PRIMARY}
      >
        {pending ? 'Copying…' : 'Save a copy'}
      </button>
      {error && (
        <p role="alert" className="w-full text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </>
  )
}

/** Report on a public project, as a flag icon: a short reason, sent to the moderators. */
export function ReportButton({ slug, viewer }: { slug: string; viewer: Viewer }) {
  const [open, setOpen] = useState(false)
  if (viewer !== 'account') {
    return <IconLink label="Log in to report this project" icon={<FlagIcon />} href={loginHref(viewer)} />
  }
  return (
    <>
      <IconButton label="Report this project" icon={<FlagIcon />} onClick={() => setOpen(true)} />
      <Modal open={open} onClose={() => setOpen(false)} title="Report this project">
        {open && <ReportForm slug={slug} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  )
}

function ReportForm({ slug, onDone }: { slug: string; onDone: () => void }) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [pending, startTransition] = useTransition()

  if (sent) {
    return (
      <div>
        <p className="text-sm text-neutral-700 dark:text-neutral-300">Thanks. A moderator will look at it.</p>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onDone} className={BUTTON}>
            Close
          </button>
        </div>
      </div>
    )
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await reportProject({ slug, reason })
          if (result.ok) setSent(true)
          else setError(result.error)
        })
      }}
      className="space-y-4"
    >
      <div>
        <label htmlFor={id} className={LABEL}>
          What is wrong?
        </label>
        <textarea
          id={id}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={REPORT_MAX}
          rows={4}
          autoFocus
          placeholder="For example: an offensive project name"
          className={`${FIELD} mt-1 resize-none`}
        />
      </div>
      {error && (
        <p role="alert" className={ERROR}>
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={BUTTON}>
          Cancel
        </button>
        <button type="submit" disabled={pending || reason.trim().length < 3} aria-busy={pending} className={PRIMARY}>
          {pending ? 'Sending…' : 'Send report'}
        </button>
      </div>
    </form>
  )
}
