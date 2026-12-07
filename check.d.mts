export interface CheckProblem {
  type: 'duplicate' | 'unregistered' | 'no-main'
  file?: string
  properties?: string[]
  message: string
}

export interface CheckResult {
  ok: boolean
  /** Number of .css files scanned. */
  files: number
  /** Files treated as the main stylesheet. */
  mainFiles: string[]
  /** Number of distinct properties the main stylesheet registers. */
  registered: number
  problems: CheckProblem[]
}

export interface CheckOptions {
  /** Build output directory, scanned recursively for .css files. */
  dir: string
  /** Property prefix. Default `--tw-`. */
  prefix?: string
  /** Which files are the main stylesheet. Default: contains `@layer theme`. */
  isMain?: (css: string, file: string) => boolean
}

export function checkCssProperties(options: CheckOptions): CheckResult
