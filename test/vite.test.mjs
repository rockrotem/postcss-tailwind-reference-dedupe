import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { build } from 'vite'
import { checkCssProperties } from '../check.mjs'
import dedupe from '../index.cjs'

const root = fileURLToPath(new URL('./fixtures/vite', import.meta.url))

async function viteBuild(postcssPlugins) {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-vite-'))
  created.push(outDir)
  await build({
    root,
    logLevel: 'silent',
    configFile: false,
    plugins: [tailwindcss()],
    css: { postcss: { plugins: postcssPlugins } },
    build: { outDir, emptyOutDir: true }
  })
  return outDir
}

const created = []
after(() => created.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

describe('Vite + @tailwindcss/vite', { timeout: 120_000 }, () => {
  it('without the plugin, the lazy chunk repeats the main sheet registrations', async () => {
    const r = checkCssProperties({ dir: await viteBuild([]) })
    assert.equal(r.ok, false)
    assert.equal(r.problems[0].type, 'duplicate')
  })

  it('with the plugin, every property is registered once, in the main sheet', async () => {
    const out = await viteBuild([dedupe()])
    const r = checkCssProperties({ dir: out })
    assert.deepEqual(r.problems, [])
    assert.ok(r.registered > 0)
    const lazy = fs.readdirSync(path.join(out, 'assets')).find((f) => f.startsWith('lazy') && f.endsWith('.css'))
    const css = fs.readFileSync(path.join(out, 'assets', lazy), 'utf8')
    assert.match(css, /\.card\{[^}]*font-weight/)
    assert.doesNotMatch(css, /@property|@layer properties/)
  })
})
