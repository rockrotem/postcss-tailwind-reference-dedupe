/**
 * Build-output check. Reads every `.css` file under a directory and confirms
 * that the dedupe is both complete and safe:
 *
 *  - duplicate:    a non-main file registers a property the main stylesheet
 *                  already registers (a sheet was missed, or it uses
 *                  `@import "tailwindcss"` instead of `@reference`).
 *  - unregistered: a non-main file uses a property that no file registers.
 *                  Unregistered custom properties inherit into children, so
 *                  stripping that registration changed behaviour.
 *
 * The main stylesheet is any file containing `@layer theme` (what
 * `@import "tailwindcss"` emits), unless `isMain` says otherwise.
 */
import fs from 'node:fs'
import path from 'node:path'

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function cssFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) return cssFiles(p)
    return entry.name.endsWith('.css') ? [p] : []
  })
}

/**
 * @param {object} options
 * @param {string} options.dir  Build output directory to scan recursively.
 * @param {string} [options.prefix]  Property prefix. Default `--tw-`.
 * @param {(css: string, file: string) => boolean} [options.isMain]
 * @returns {{ ok: boolean, files: number, mainFiles: string[], registered: number, problems: { type: 'duplicate' | 'unregistered' | 'no-main', file?: string, properties?: string[], message: string }[] }}
 */
export function checkCssProperties({
  dir,
  prefix = '--tw-',
  isMain = (css) => css.includes('@layer theme')
}) {
  const p = escape(prefix)
  const registeredIn = (css) =>
    new Set([...css.matchAll(new RegExp(`@property\\s+(${p}[\\w-]+)`, 'g'))].map((m) => m[1]))
  const usedIn = (css) =>
    new Set([...css.matchAll(new RegExp(`(${p}[\\w-]+)`, 'g'))].map((m) => m[1]))

  const files = cssFiles(dir).map((file) => {
    const css = fs.readFileSync(file, 'utf8')
    return { file: path.relative(process.cwd(), file), css, main: isMain(css, file) }
  })
  const mains = files.filter((f) => f.main)
  const problems = []

  if (mains.length === 0) {
    problems.push({
      type: 'no-main',
      message: `No main stylesheet (a file containing "@layer theme") found under ${dir}.`
    })
    return { ok: false, files: files.length, mainFiles: [], registered: 0, problems }
  }

  const mainProps = new Set(mains.flatMap((f) => [...registeredIn(f.css)]))

  for (const f of files.filter((x) => !x.main)) {
    const own = registeredIn(f.css)
    const duplicate = [...own].filter((name) => mainProps.has(name))
    if (duplicate.length > 0) {
      problems.push({
        type: 'duplicate',
        file: f.file,
        properties: duplicate,
        message: `${f.file}: re-registers ${duplicate.length} ${prefix}* properties the main stylesheet already ships (${duplicate.join(', ')}).`
      })
    }
    const unregistered = [...usedIn(f.css)].filter((name) => !mainProps.has(name) && !own.has(name))
    if (unregistered.length > 0) {
      problems.push({
        type: 'unregistered',
        file: f.file,
        properties: unregistered,
        message: `${f.file}: uses ${unregistered.join(', ')} but no stylesheet registers it.`
      })
    }
  }

  return {
    ok: problems.length === 0,
    files: files.length,
    mainFiles: mains.map((f) => f.file),
    registered: mainProps.size,
    problems
  }
}
