// Shows how long the match lists would be at different thresholds, over every raw paint.
//   npx tsx scripts/list-sizes.ts

import { findMatches } from '../src/lib/colour/match'
import { loadAllRaw } from './lib/raw'

const paints = loadAllRaw()
const exactOptions = [1, 2]
const closeOptions = [5, 8, 10]

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)] ?? 0
}

console.log(`${paints.length} paints. Other brands only.\n`)
console.log('exact<=  close<=  median exact  median close  no match at all  90th pct close')
for (const exactMax of exactOptions) {
  for (const closeMax of closeOptions) {
    const exact: number[] = []
    const close: number[] = []
    let none = 0
    for (const p of paints) {
      const r = findMatches({ lab: p.lab, paint: p }, paints, { thresholds: { exactMax, closeMax } })
      exact.push(r.exact.length)
      close.push(r.close.length)
      if (r.exact.length + r.close.length === 0) none++
    }
    const sorted = [...close].sort((a, b) => a - b)
    console.log(
      `${String(exactMax).padStart(7)}  ${String(closeMax).padStart(7)}  ${String(median(exact)).padStart(12)}  ${String(median(close)).padStart(12)}  ${String(none).padStart(15)}  ${String(sorted[Math.floor(sorted.length * 0.9)]).padStart(14)}`,
    )
  }
}
