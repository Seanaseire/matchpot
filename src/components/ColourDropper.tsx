'use client'

import { useEffect, useRef, useState } from 'react'

import { QUIET } from '@/components/button-styles'
import { EyeDropperButton } from '@/components/EyeDropperButton'

/** Largest side of the image as drawn, in pixels, so big photos stay light on memory. */
const MAX_SIDE = 1200
/** Pixels either side of the picked point that are averaged, to smooth out photo noise. */
const RADIUS = 2

const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0')

/**
 * A colour picker for paint search: a dropper button that picks a colour from the screen, and a
 * photo button that shows an image to pick from. The photo is read in the browser and never
 * uploaded. Calls `onPick` with "#rrggbb".
 *
 * The dropper uses the EyeDropper API where the browser has it, and the browser's own colour
 * picker otherwise (most have a dropper in it). On the photo, tap or drag to pick.
 */
export function ColourDropper({ onPick, children }: { onPick: (hex: string) => void; children: React.ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [point, setPoint] = useState<{ x: number; y: number; hex: string } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  // Draw the photo once the canvas is on the page.
  useEffect(() => {
    if (!image) return
    // The canvas is on the page whenever there is an image.
    const c = canvas.current!
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    c.width = Math.max(1, Math.round(image.naturalWidth * scale))
    c.height = Math.max(1, Math.round(image.naturalHeight * scale))
    c.getContext('2d', { willReadFrequently: true })?.drawImage(image, 0, 0, c.width, c.height)
  }, [image])

  function openFile(file: File | undefined) {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setProblem('That file is not an image.')
      return
    }
    setProblem(null)
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      setPoint(null)
      setImage(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setProblem('That image could not be opened.')
    }
    img.src = url
  }

  function pickAt(e: React.PointerEvent<HTMLCanvasElement>) {
    // Called from the canvas's own events, so it is there. A browser can refuse a 2D context.
    const c = canvas.current!
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const box = c.getBoundingClientRect()
    const fx = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
    const fy = Math.min(1, Math.max(0, (e.clientY - box.top) / box.height))
    const x = Math.min(c.width - 1, Math.floor(fx * c.width))
    const y = Math.min(c.height - 1, Math.floor(fy * c.height))
    const x0 = Math.max(0, x - RADIUS)
    const y0 = Math.max(0, y - RADIUS)
    const w = Math.min(c.width, x + RADIUS + 1) - x0
    const h = Math.min(c.height, y + RADIUS + 1) - y0
    const data = ctx.getImageData(x0, y0, w, h).data
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3]! < 128) continue // transparent parts of a PNG
      r += data[i]!
      g += data[i + 1]!
      b += data[i + 2]!
      n++
    }
    if (!n) return
    const hex = `#${toHex(r / n)}${toHex(g / n)}${toHex(b / n)}`
    setPoint({ x: fx, y: fy, hex })
    onPick(hex)
  }

  const iconButton = `${QUIET} !p-2.5 shrink-0`

  return (
    <div>
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">{children}</div>
        <EyeDropperButton onPick={onPick} onStart={() => setProblem(null)} className={iconButton} />
        <button type="button" onClick={() => fileInput.current?.click()} aria-label="Pick a colour from a photo" title="Pick from a photo" className={iconButton}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="9" cy="9" r="2" />
            <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
          </svg>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            openFile(e.target.files?.[0])
            e.target.value = '' // so the same file can be chosen again
          }}
        />
      </div>
      {problem && (
        <p role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {problem}
        </p>
      )}
      {image && (
        <div className="relative mt-3">
          <div className="relative mx-auto w-fit">
            <canvas
              ref={canvas}
              aria-label="Your photo. Tap or drag on it to pick a colour."
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                pickAt(e)
              }}
              onPointerMove={(e) => e.buttons & 1 && pickAt(e)}
              className="block max-h-[min(30vh,14rem)] max-w-full cursor-crosshair touch-none rounded-xl ring-1 ring-black/10 dark:ring-white/10"
            />
            {point && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.5)]"
                style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, backgroundColor: point.hex }}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setImage(null)
                setPoint(null)
              }}
              aria-label="Remove the photo"
              title="Remove the photo"
              className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/50 text-white hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
