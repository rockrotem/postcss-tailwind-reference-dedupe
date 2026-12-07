import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/postcss'
import postcss from 'postcss'
import dedupe from '../index.cjs'

// An (almost) empty folder inside the package: Tailwind resolves "tailwindcss"
// from here, and scans it for classes, so nothing else in the repo leaks in.
const base = fileURLToPath(new URL('./fixtures/postcss', import.meta.url))
const file = (name) => path.join(base, name)

const tw = (css, from = file('sheet.css'), options) =>
  postcss([tailwindcss({ base, optimize: false }), dedupe(options)])
    .process(css, { from })
    .then((r) => r.css)

describe('reference sheets', () => {
  it('removes the duplicated @property rules and @layer properties, keeps the declarations', async () => {
    const css = await tw(`@reference "tailwindcss";\n.card { @apply font-semibold shadow-md; }`)
    assert.doesNotMatch(css, /@property/)
    assert.doesNotMatch(css, /@layer properties/)
    assert.match(css, /font-weight: var\(--font-weight-semibold/)
    assert.match(css, /box-shadow:/)
  })

  it('keeps @property rules outside the prefix (your own registered properties)', async () => {
    const css = await tw(
      `@reference "tailwindcss";\n@property --count { syntax: "<integer>"; inherits: false; initial-value: 0; }\n.card { @apply font-bold; }`
    )
    assert.match(css, /@property --count/)
    assert.doesNotMatch(css, /@property --tw-/)
  })

  it('also strips CSS Modules (Tailwind skips the fallback block there, not the @property rules)', async () => {
    const css = await tw(`@reference "tailwindcss";\n.card { @apply font-bold; }`, file('card.module.css'))
    assert.doesNotMatch(css, /@property/)
    assert.match(css, /font-weight/)
  })

  it('reports what it removed through onStrip', async () => {
    const reports = []
    await tw(`@reference "tailwindcss";\n.card { @apply font-bold; }`, file('card.css'), {
      onStrip: (r) => reports.push(r)
    })
    assert.equal(reports.length, 1)
    assert.equal(reports[0].file, file('card.css'))
    assert.deepEqual(reports[0].properties, ['--tw-font-weight'])
  })

  it('can keep the @layer properties fallback (removeLayer: false)', async () => {
    const css = await tw(`@reference "tailwindcss";\n.card { @apply font-bold; }`, undefined, { removeLayer: false })
    assert.match(css, /@layer properties/)
    assert.doesNotMatch(css, /@property/)
  })
})

describe('sheets that are not @reference sheets', () => {
  it('leaves the main stylesheet alone', async () => {
    const css = await tw(`@import "tailwindcss";\n@source inline("font-bold");`)
    assert.match(css, /@property --tw-font-weight/)
    assert.match(css, /@layer properties/)
  })

  it('ignores @reference inside a comment', async () => {
    const css = await postcss([dedupe()]).process(
      `/* uses @reference elsewhere */\n@property --tw-x { syntax: "*"; inherits: false; }`,
      { from: file('plain.css') }
    ).css
    assert.match(css, /@property --tw-x/)
  })
})

describe('detection', () => {
  it('reads the original file from disk when PostCSS only sees compiled CSS (Vite)', async () => {
    const original = file('vite-card.css')
    after(() => fs.rmSync(original, { force: true }))
    fs.writeFileSync(original, `@reference "tailwindcss";\n.card { @apply font-bold; }`)
    const compiled = `@layer properties { @supports (x: y) { * { --tw-font-weight: initial; } } }\n.card { font-weight: 700; }\n@property --tw-font-weight { syntax: "*"; inherits: false; }`
    const css = (await postcss([dedupe()]).process(compiled, { from: `${original}?direct` })).css
    assert.doesNotMatch(css, /@property|@layer properties/)
  })

  it('accepts a custom isReferenceSheet and prefix', async () => {
    const css = (
      await postcss([dedupe({ prefix: ['--x-'], isReferenceSheet: ({ file: f }) => f.endsWith('.part.css') })]).process(
        `@property --x-a { syntax: "*"; inherits: false; }\n@property --tw-b { syntax: "*"; inherits: false; }`,
        { from: file('a.part.css') }
      )
    ).css
    assert.doesNotMatch(css, /--x-a/)
    assert.match(css, /@property --tw-b/)
  })

  it('usesReference handles quotes, comments and lookalikes', () => {
    assert.equal(dedupe.usesReference(`@reference "tailwindcss";`), true)
    assert.equal(dedupe.usesReference(`@reference './app.css';`), true)
    assert.equal(dedupe.usesReference(`/* @reference "x"; */ .a{}`), false)
    assert.equal(dedupe.usesReference(`.a { content: "x@reference y" }`), false)
  })
})
