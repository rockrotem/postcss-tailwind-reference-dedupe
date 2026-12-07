'use strict'

/**
 * postcss-tailwind-reference-dedupe
 *
 * Tailwind CSS v4 compiles every stylesheet on its own. A sheet that pulls the
 * design system in with `@reference` and uses `@apply` still gets its own copy
 * of the `@property --tw-*` registrations and the `@layer properties { … }`
 * fallback block for every utility it applies. Your main stylesheet (the one
 * with `@import "tailwindcss"`) already ships the same rules, so each extra
 * sheet repeats them.
 *
 * This plugin runs after Tailwind and removes those rules from `@reference`
 * sheets only. The main stylesheet is never touched.
 */

const fs = require('node:fs')

const PLUGIN_NAME = 'postcss-tailwind-reference-dedupe'
const COMMENT = /\/\*[\s\S]*?\*\//g
const REFERENCE_DIRECTIVE = /(^|[;{}\s])@reference[\s'"]/

/**
 * Whether a stylesheet source declares `@reference`. Comments are ignored, so
 * a comment that merely mentions the directive does not count.
 * @param {string} source
 * @returns {boolean}
 */
function usesReference(source) {
  return REFERENCE_DIRECTIVE.test(source.replace(COMMENT, ''))
}

/**
 * The file's text as it is on disk, or `undefined`. Build tools tack queries
 * onto ids (`card.css?inline`, `App.vue?vue&type=style&index=0&lang.css`);
 * they are dropped before reading.
 * @param {string | undefined} file
 */
function readOriginal(file) {
  if (!file) return undefined
  try {
    return fs.readFileSync(file.replace(/[?#].*$/, ''), 'utf8')
  } catch {
    return undefined
  }
}

/**
 * Default detection. Two sources are checked:
 *  1. The CSS PostCSS received. Under PostCSS-based setups (`@tailwindcss/postcss`
 *     in the same config: Next.js, webpack, PostCSS CLI) Tailwind replaces the
 *     nodes but `root.source.input.css` keeps the original text.
 *  2. The file on disk. Under Vite, `@tailwindcss/vite` compiles the file
 *     before Vite's PostCSS step runs, so the text PostCSS receives is already
 *     Tailwind's output and no longer contains `@reference`.
 * @param {{ source: string | undefined, file: string | undefined }} ctx
 */
function defaultIsReferenceSheet({ source, file }) {
  if (source && usesReference(source)) return true
  const original = readOriginal(file)
  return original !== undefined && usesReference(original)
}

/**
 * @param {import('./index').Options} [options]
 * @returns {import('postcss').Plugin}
 */
function tailwindReferenceDedupe(options = {}) {
  const prefixes = [].concat(options.prefix ?? '--tw-')
  const removeLayer = options.removeLayer ?? true
  const isReferenceSheet = options.isReferenceSheet ?? defaultIsReferenceSheet
  const onStrip = options.onStrip

  return {
    postcssPlugin: PLUGIN_NAME,
    OnceExit(root) {
      const input = root.source && root.source.input
      const file = input && input.file
      const source = input && input.css
      if (!isReferenceSheet({ source, file })) return

      const removed = []
      root.walkAtRules((rule) => {
        const params = rule.params.trim()
        if (
          rule.name === 'property' &&
          prefixes.some((prefix) => params.startsWith(prefix))
        ) {
          removed.push(params)
          rule.remove()
        } else if (
          removeLayer &&
          rule.name === 'layer' &&
          params === 'properties'
        ) {
          // Both the `@layer properties;` order statement and the
          // `@layer properties { @supports (…) { *, ::before, … } }` block.
          // The main stylesheet declares the layer and ships the fallback.
          rule.remove()
        }
      })

      if (onStrip && removed.length > 0) onStrip({ file, properties: removed })
    }
  }
}

tailwindReferenceDedupe.postcss = true

module.exports = tailwindReferenceDedupe
module.exports.default = tailwindReferenceDedupe
module.exports.usesReference = usesReference
