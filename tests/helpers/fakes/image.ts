import { vi } from 'vitest'

/**
 * Stand-ins for what jsdom does not do with pictures: load an image from an object URL, and
 * draw and read pixels on a canvas.
 *
 * - `URL.createObjectURL` returns `blob:fake/<n>`; `revokeObjectURL` is recorded.
 * - `Image` loads (or, with `failImages`, errors) on the next tick, `width` by `height` pixels.
 * - A canvas's 2D context records `drawImage` and answers `getImageData` from `pixel`, a
 *   function of (x, y) giving [r, g, b, a].
 */
export const picture = {
  width: 800,
  height: 500,
  failImages: false,
  pixel: ((): [number, number, number, number] => [0, 0, 0, 255]) as (x: number, y: number) => [number, number, number, number],
  noContext: false,
  revoked: [] as string[],
  drawn: 0,
}

export function installPictureFakes(): void {
  let n = 0
  picture.revoked = []
  picture.drawn = 0
  vi.stubGlobal('URL', Object.assign(class extends URL {}, URL, {
    createObjectURL: () => `blob:fake/${++n}`,
    revokeObjectURL: (url: string) => void picture.revoked.push(url),
  }))
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = picture.width
      naturalHeight = picture.height
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_: string) {
        setTimeout(() => (picture.failImages ? this.onerror?.() : this.onload?.()), 0)
      }
    },
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    if (picture.noContext) return null
    return {
      drawImage: () => void picture.drawn++,
      getImageData: (x0: number, y0: number, w: number, h: number) => {
        const data = new Uint8ClampedArray(w * h * 4)
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) data.set(picture.pixel(x0 + x, y0 + y), (y * w + x) * 4)
        return { data }
      },
    } as unknown as CanvasRenderingContext2D
  } as never)
}
