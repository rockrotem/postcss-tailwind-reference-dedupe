import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { checkCssProperties } from '../check.mjs'

const CLI = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url))
const MAIN = `@layer theme{:root{--x:1}}.a{font-weight:var(--tw-font-weight)}@property --tw-font-weight{syntax:"*";inherits:false}`

function build(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tw-check-'))
  created.push(dir)
  for (const [name, css] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), css)
  }
  return dir
}

const created = []
after(() => created.forEach((d) => fs.rmSync(d, { recursive: true, force: true })))

describe('checkCssProperties', () => {
  it('passes when only the main stylesheet registers', () => {
    const r = checkCssProperties({ dir: build({ 'main.css': MAIN, 'chunks/card.css': '.c{font-weight:var(--tw-font-weight)}' }) })
    assert.equal(r.ok, true)
    assert.equal(r.registered, 1)
  })

  it('flags a duplicate registration', () => {
    const r = checkCssProperties({
      dir: build({ 'main.css': MAIN, 'card.css': '.c{}@property --tw-font-weight{syntax:"*";inherits:false}' })
    })
    assert.equal(r.ok, false)
    assert.equal(r.problems[0].type, 'duplicate')
    assert.deepEqual(r.problems[0].properties, ['--tw-font-weight'])
  })

  it('flags a property nobody registers', () => {
    const r = checkCssProperties({ dir: build({ 'main.css': MAIN, 'card.css': '.c{--tw-blur:blur(4px)}' }) })
    assert.equal(r.problems[0].type, 'unregistered')
    assert.deepEqual(r.problems[0].properties, ['--tw-blur'])
  })

  it('fails when there is no main stylesheet', () => {
    const r = checkCssProperties({ dir: build({ 'card.css': '.c{}' }) })
    assert.equal(r.problems[0].type, 'no-main')
  })

  it('CLI exits 0 on success and 1 on a problem', () => {
    assert.match(execFileSync('node', [CLI, build({ 'main.css': MAIN })], { encoding: 'utf8' }), /✔/)
    assert.throws(() => execFileSync('node', [CLI, build({ 'main.css': MAIN, 'x.css': '.x{--tw-nope:1}' })], { stdio: 'pipe' }))
  })
})
