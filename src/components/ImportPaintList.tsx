'use client'

import { useId, useState, useTransition } from 'react'

import { ERROR, FIELD, LABEL, PRIMARY, TEXT_BUTTON } from '@/components/button-styles'
import { PAINT_LIST_HEADER, PAINT_LIST_TEMPLATE, paintListInstructions } from '@/lib/paint-list'
import { addPaintsToCollection, checkPaintList, type CheckedLine } from '@/server/actions/collection'
import type { CollectionPaint } from '@/server/queries/collection'

/**
 * Import a CSV list of paints into the collection: pick a file or paste the text, check it,
 * then add the paints found. The format is in src/lib/paint-list.ts; "Copy instructions for an
 * AI" copies it with the brand names, so a chat tool can write the file.
 */
export function ImportPaintList({ brandNames, have, onAdded }: { brandNames: string[]; have: ReadonlySet<string>; onAdded: (paints: CollectionPaint[]) => void }) {
  const ids = { text: useId(), file: useId() }
  const [text, setText] = useState('')
  const [lines, setLines] = useState<CheckedLine[] | null>(null)
  // Suggestions the user is taking, by line. Likely ones start ticked.
  const [accepted, setAccepted] = useState<ReadonlySet<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [pending, startTransition] = useTransition()

  // Paints to add: found, guessed or a ticked suggestion, not already in the collection, each once.
  const taken = (l: CheckedLine): l is Extract<CheckedLine, { paint: CollectionPaint }> =>
    l.status === 'found' || l.status === 'guessed' || (l.status === 'suggested' && accepted.has(l.line))
  const checked = lines ?? []
  const toAdd = [...new Map(checked.filter(taken).filter((l) => !have.has(l.paint.id)).map((l) => [l.paint.id, l.paint] as const)).values()]
  const count = (s: CheckedLine['status']) => checked.filter((l) => l.status === s).length
  const already = new Set(checked.filter(taken).filter((l) => have.has(l.paint.id)).map((l) => l.paint.id)).size

  function check(value: string) {
    setError(null)
    setLines(null)
    startTransition(async () => {
      const r = await checkPaintList(value)
      if (r.ok) {
        setLines(r.data)
        setAccepted(new Set(r.data.filter((l) => l.status === 'suggested' && l.likely).map((l) => l.line)))
      } else setError(r.error)
    })
  }

  function toggle(line: number) {
    setAccepted((now) => {
      const next = new Set(now)
      if (next.has(line)) next.delete(line)
      else next.add(line)
      return next
    })
  }

  function add() {
    setError(null)
    startTransition(async () => {
      const r = await addPaintsToCollection(toAdd.map((p) => p.id))
      if (r.ok) {
        onAdded(toAdd)
        setLines(null)
        setText('')
      } else setError(r.error)
    })
  }

  async function copyInstructions() {
    await navigator.clipboard.writeText(paintListInstructions(brandNames))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (lines) {
    const problems = lines.filter((l): l is Exclude<CheckedLine, { status: 'found' }> => l.status !== 'found')
    return (
      <div className="space-y-4">
        <p className="text-sm">
          <span className="font-semibold">{count('found') + count('guessed')} found</span>
          {count('guessed') > 0 && <>, {count('guessed')} of them guessed</>}
          {count('suggested') > 0 && <>, {count('suggested')} with a suggestion</>}
          {count('not-found') > 0 && <>, {count('not-found')} not found</>}
          {already > 0 && <>. {already} already in your collection</>}.
        </p>
        {problems.length > 0 && (
          <ul className="max-h-[min(40vh,18rem)] divide-y divide-neutral-200 overflow-y-auto rounded-xl border border-neutral-200 text-sm dark:divide-neutral-800 dark:border-neutral-800">
            {problems.map((l) => (
              <li key={l.line} className="flex items-start gap-3 px-3 py-2">
                {l.status === 'suggested' ? (
                  <input
                    type="checkbox"
                    id={`${ids.text}-s${l.line}`}
                    checked={accepted.has(l.line)}
                    onChange={() => toggle(l.line)}
                    className="mt-0.5 size-4 shrink-0 accent-neutral-900 dark:accent-white"
                  />
                ) : l.status === 'guessed' ? (
                  <span aria-hidden="true" className="mt-0.5 size-5 shrink-0 rounded border border-neutral-200 dark:border-neutral-700" style={{ backgroundColor: l.paint.hex }} />
                ) : (
                  <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-red-100 text-xs font-bold text-red-800 dark:bg-red-950 dark:text-red-200">!</span>
                )}
                <span className="min-w-0">
                  <span className="block text-xs text-neutral-500">Line {l.line}: {l.text}</span>
                  {l.status === 'suggested' ? (
                    <label htmlFor={`${ids.text}-s${l.line}`} className="flex cursor-pointer items-center gap-2">
                      <span aria-hidden="true" className="size-4 shrink-0 rounded border border-neutral-200 dark:border-neutral-700" style={{ backgroundColor: l.paint.hex }} />
                      <span>
                        Did you mean <span className="font-medium">{l.paint.brandName} {l.paint.name}</span>
                        {l.paint.range ? ` (${l.paint.range})` : ''}?
                      </span>
                    </label>
                  ) : l.status === 'guessed' ? (
                    <span className="block">
                      Took <span className="font-medium">{l.paint.name}</span> ({l.paint.range ?? 'no range'}). {l.others} other {l.others === 1 ? 'paint has' : 'paints have'} that name; add a range to choose.
                    </span>
                  ) : (
                    <span className="block text-red-800 dark:text-red-300">{l.reason}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {error && <p role="alert" className={ERROR}>{error}</p>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={() => setLines(null)} className={TEXT_BUTTON}>
            Back
          </button>
          <button type="button" onClick={add} disabled={pending || toAdd.length === 0} aria-busy={pending} className={PRIMARY}>
            {pending ? 'Adding\u2026' : toAdd.length === 0 ? 'Nothing new to add' : `Add ${toAdd.length} ${toAdd.length === 1 ? 'paint' : 'paints'}`}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        A CSV file with one paint per line, starting with the line <code className="rounded bg-neutral-100 px-1 font-mono text-xs dark:bg-neutral-800">{PAINT_LIST_HEADER}</code>. Only brand and name are
        needed; a code finds the paint for sure. To have an AI tool write it, copy the instructions and paste them in with your list.
      </p>
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={copyInstructions} className={TEXT_BUTTON}>
          {copied ? 'Copied' : 'Copy instructions for an AI'}
        </button>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(PAINT_LIST_TEMPLATE)}`} download="matchpot-paints.csv" className={TEXT_BUTTON}>
          Download a template
        </a>
      </div>
      <div>
        <label htmlFor={ids.file} className={LABEL}>
          Choose a file
        </label>
        <input
          id={ids.file}
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const value = await file.text()
            setText(value)
            check(value)
          }}
          className="mt-1 block w-full text-sm file:mr-3 file:rounded-full file:border file:border-neutral-300 file:bg-white file:px-4 file:py-1.5 file:text-sm file:font-semibold hover:file:bg-neutral-100 dark:file:border-neutral-700 dark:file:bg-neutral-900"
        />
      </div>
      <div>
        <label htmlFor={ids.text} className={LABEL}>
          Or paste the list
        </label>
        <textarea
          id={ids.text}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          spellCheck={false}
          placeholder={PAINT_LIST_TEMPLATE}
          className={`${FIELD} mt-1 resize-y font-mono text-xs`}
        />
      </div>
      {error && <p role="alert" className={ERROR}>{error}</p>}
      <div className="flex justify-end">
        <button type="button" onClick={() => check(text)} disabled={pending || text.trim() === ''} aria-busy={pending} className={PRIMARY}>
          {pending ? 'Checking\u2026' : 'Check list'}
        </button>
      </div>
    </div>
  )
}
