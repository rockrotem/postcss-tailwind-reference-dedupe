import type { Plugin } from 'postcss'

declare function tailwindReferenceDedupe(options?: tailwindReferenceDedupe.Options): Plugin

declare namespace tailwindReferenceDedupe {
  export interface ReferenceSheetContext {
    /** The CSS text PostCSS received for this file (may already be Tailwind's output). */
    source: string | undefined
    /** Absolute path of the file, possibly with a build-tool query (`?inline`). */
    file: string | undefined
  }

  export interface StripReport {
    file: string | undefined
    /** The removed `@property` names, e.g. `['--tw-font-weight', '--tw-shadow']`. */
    properties: string[]
  }

  export interface Options {
    /**
     * `@property` names starting with this prefix (or any of these prefixes) are
     * removed from `@reference` sheets. Default: `'--tw-'`.
     */
    prefix?: string | string[]
    /**
     * Also remove `@layer properties` (the order statement and the fallback
     * block for browsers without `@property`). Default: `true`.
     */
    removeLayer?: boolean
    /**
     * Decide which files are stripped. Default: the source or the file on disk
     * contains an `@reference` directive (comments ignored).
     */
    isReferenceSheet?: (ctx: ReferenceSheetContext) => boolean
    /** Called once per stripped file, for logging or reporting. */
    onStrip?: (report: StripReport) => void
  }

  export const postcss: true

  /** Whether a stylesheet source declares `@reference` (comments ignored). */
  export function usesReference(source: string): boolean

  export { tailwindReferenceDedupe as default }
}

export = tailwindReferenceDedupe
