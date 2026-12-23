'use client'

import { useEffect, useId, useRef, useState } from 'react'

import { BUTTON, FIELD, LABEL, PRIMARY } from '@/components/button-styles'
import { EyeDropperButton } from '@/components/EyeDropperButton'
import { Modal } from '@/components/Modal'
import { normaliseHex } from '@/lib/colour/convert'
import { hexToHsv, hsvToHex, hsvToRgb, wheelAt, wheelPoint, type Hsv } from '@/lib/colour/wheel'

/** The wheel's width and height as drawn on the page, in CSS pixels. */
const SIZE = 240
/** Drawn at twice that, so it is sharp on high-density screens. */
const PIXELS = SIZE * 2

/**
 * A dialog with a colour wheel (hue round the circle, saturation outwards), a brightness
 * slider and a dropper that picks from the screen, for choosing a colour without typing. Everything the wheel does is also on the
 * sliders and the hex box, so it works by keyboard. "Find paints" calls `onPick` with
 * "#rrggbb". `initial` is where the wheel starts, as a hex colour.
 */
export function ColourWheelDialog({
  open,
  onClose,
  initial,
  onPick,
}: {
  open: boolean
  onClose: () => void
  initial: string
  onPick: (hex: string) => void
}) {
  return (
    <Modal open={open} onClose={onClose} title="Pick a colour">
      {/* Keyed on open, so the wheel starts from `initial` each time. */}
      {open && <Wheel key={String(open)} initial={initial} onPick={onPick} onClose={onClose} />}
    </Modal>
  )
}

function Wheel({ initial, onPick, onClose }: { initial: string; onPick: (hex: string) => void; onClose: () => void }) {
  const id = useId()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(normaliseHex(initial) ?? '#FF0000'))
  const [text, setText] = useState(() => hsvToHex(hsv))
  const hex = hsvToHex(hsv)

  /** Changes the colour from the wheel or a slider, and brings the hex box into line. */
  function change(next: Hsv) {
    setHsv(next)
    setText(hsvToHex(next))
  }

  // Draw the wheel at the current brightness.
  useEffect(() => {
    // The canvas is on the page whenever this runs. A browser can refuse a 2D context.
    const ctx = canvas.current!.getContext('2d')
    if (!ctx) return
    const image = ctx.createImageData(PIXELS, PIXELS)
    const radius = PIXELS / 2
    for (let y = 0; y < PIXELS; y++) {
      for (let x = 0; x < PIXELS; x++) {
        const at = wheelAt(x + 0.5 - radius, y + 0.5 - radius, radius)
        if (!at.inside) continue
        const { r, g, b } = hsvToRgb({ h: at.h, s: at.s, v: hsv.v })
        const i = (y * PIXELS + x) * 4
        image.data[i] = r
        image.data[i + 1] = g
        image.data[i + 2] = b
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  }, [hsv.v])

  function pickAt(e: React.PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const radius = box.width / 2
    const at = wheelAt(e.clientX - box.left - radius, e.clientY - box.top - radius, radius)
    change({ h: at.h, s: at.s, v: hsv.v })
  }

  const marker = wheelPoint(hsv.h, hsv.s, SIZE / 2)
  const slider = 'w-full accent-neutral-900 dark:accent-neutral-100'

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onPick(hex)
        onClose()
      }}
      className="space-y-4"
    >
      <div className="relative mx-auto" style={{ width: SIZE, height: SIZE }}>
        <canvas
          ref={canvas}
          width={PIXELS}
          height={PIXELS}
          aria-label="Colour wheel. Tap or drag to choose a colour. The sliders below do the same."
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            pickAt(e)
          }}
          onPointerMove={(e) => e.buttons & 1 && pickAt(e)}
          className="block size-full cursor-crosshair touch-none rounded-full ring-1 ring-black/10 dark:ring-white/10"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.5)]"
          style={{ left: SIZE / 2 + marker.dx, top: SIZE / 2 + marker.dy, backgroundColor: hex }}
        />
      </div>

      <div className="flex justify-center">
        <EyeDropperButton onPick={(picked) => change(hexToHsv(picked))} className={BUTTON}>
          Pick from the screen
        </EyeDropperButton>
      </div>

      <div className="space-y-3 text-sm">
        <label className="block">
          <span className={LABEL}>Hue</span>
          <input type="range" min={0} max={359} value={Math.round(hsv.h) % 360} onChange={(e) => change({ ...hsv, h: Number(e.target.value) })} className={slider} />
        </label>
        <label className="block">
          <span className={LABEL}>Saturation</span>
          <input type="range" min={0} max={100} value={Math.round(hsv.s * 100)} onChange={(e) => change({ ...hsv, s: Number(e.target.value) / 100 })} className={slider} />
        </label>
        <label className="block">
          <span className={LABEL}>Brightness</span>
          <input type="range" min={0} max={100} value={Math.round(hsv.v * 100)} onChange={(e) => change({ ...hsv, v: Number(e.target.value) / 100 })} className={slider} />
        </label>
      </div>

      <div className="flex items-end gap-3">
        <span aria-hidden="true" className="size-11 shrink-0 rounded-xl border border-neutral-300 dark:border-neutral-700" style={{ backgroundColor: hex }} />
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-hex`} className={LABEL}>
            Hex colour
          </label>
          <input
            id={`${id}-hex`}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              const norm = normaliseHex(e.target.value)
              if (norm) setHsv(hexToHsv(norm))
            }}
            spellCheck={false}
            autoComplete="off"
            maxLength={7}
            className={`${FIELD} mt-1`}
          />
        </div>
        <button type="submit" className={PRIMARY}>
          Find paints
        </button>
      </div>
    </form>
  )
}
