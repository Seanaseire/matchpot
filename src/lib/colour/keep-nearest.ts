// Keeps the few closest of many, without sorting all of them. Pure.
//
// Ranking the whole catalogue to use the top three means two arrays of several thousand objects
// and a full sort, per slot. This keeps only what it needs.
//
// Among equal distances the one offered first is kept first, which is what a stable sort of the
// whole list would give, so swapping a sort for this does not change the answer.

export interface Nearest<T> {
  offer(item: T, distance: number): void
  /** Closest first. At most `k` long. */
  take(): Array<{ item: T; distance: number }>
}

export function keepNearest<T>(k: number): Nearest<T> {
  const kept: Array<{ item: T; distance: number }> = []
  return {
    offer(item, distance) {
      if (k <= 0) return
      // Full, and this is no closer than the furthest kept: it would be inserted last and dropped.
      if (kept.length >= k && distance >= kept[kept.length - 1]!.distance) return
      let at = kept.length
      // Strictly greater, so an equal distance lands after the one already there.
      while (at > 0 && kept[at - 1]!.distance > distance) at--
      kept.splice(at, 0, { item, distance })
      if (kept.length > k) kept.pop()
    },
    take: () => kept,
  }
}
