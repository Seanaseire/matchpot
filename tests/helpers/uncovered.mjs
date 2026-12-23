// Lists what a coverage run left uncovered, file by file, from coverage-tmp/coverage-final.json.
// For working on one file at a time:
//   npx vitest run <tests> --coverage --coverage.reporter=json --coverage.reportsDirectory=coverage-tmp --coverage.include=<files>
//   node tests/helpers/uncovered.mjs
import { readFileSync } from 'node:fs'

const cov = JSON.parse(readFileSync('coverage-tmp/coverage-final.json', 'utf8'))
for (const [file, d] of Object.entries(cov)) {
  const out = []
  for (const [id, fn] of Object.entries(d.fnMap)) if (!d.f[id]) out.push(`function ${fn.name} line ${fn.loc.start.line}`)
  for (const [id, b] of Object.entries(d.branchMap))
    d.b[id].forEach((count, i) => {
      if (!count) {
        const l = b.locations[i] || b.loc
        out.push(`branch line ${l.start.line}:${l.start.column}`)
      }
    })
  for (const [id, s] of Object.entries(d.statementMap)) if (!d.s[id]) out.push(`statement line ${s.start.line}`)
  console.log(file.split(/[\\/]src[\\/]/)[1], out.length ? '\n  ' + out.join('\n  ') : '100%')
}
