#!/usr/bin/env node
import path from 'node:path'
import { parseArgs } from 'node:util'
import { checkCssProperties } from '../check.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    prefix: { type: 'string', default: '--tw-' },
    json: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false }
  }
})

if (values.help || positionals.length === 0) {
  process.stdout.write(`Usage: tailwind-reference-dedupe-check <build-dir> [--prefix --tw-] [--json]

Scans every .css file under <build-dir> (e.g. .next/static, dist) and fails when
  - a sheet re-registers a property the main stylesheet already registers, or
  - a sheet uses a property that no stylesheet registers.
`)
  process.exit(positionals.length === 0 && !values.help ? 1 : 0)
}

const dir = path.resolve(positionals[0])
let result
try {
  result = checkCssProperties({ dir, prefix: values.prefix })
} catch (error) {
  process.stderr.write(`✖ Cannot read ${dir}: ${error.message}\n`)
  process.exit(1)
}

if (values.json) {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n')
} else if (result.ok) {
  process.stdout.write(
    `✔ ${result.files} CSS files, ${result.registered} ${values.prefix}* properties registered once (in ${result.mainFiles.join(', ')}), no duplicates.\n`
  )
} else {
  process.stderr.write(`✖ ${result.problems.length} problem(s):\n${result.problems.map((p) => `  - ${p.message}`).join('\n')}\n`)
}
process.exit(result.ok ? 0 : 1)
