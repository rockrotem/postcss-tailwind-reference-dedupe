# postcss-tailwind-reference-dedupe

A PostCSS plugin for Tailwind CSS v4. It removes the `@property --tw-*`
rules and the `@layer properties` block that Tailwind adds to every
stylesheet that uses `@reference` + `@apply`. Your main stylesheet already
ships the same rules.

It also includes a **build-output check**. The check fails CI if a duplicate
comes back, or if removing one would change how a page renders.

```bash
npm install -D postcss-tailwind-reference-dedupe
```

- No configuration needed. Tested with Next.js 16 (Turbopack and webpack), Vite 8 and the PostCSS API.
- Changes only `@reference` sheets. The main stylesheet is never modified.
- Leaves your declarations and your own `@property` rules alone.
- Zero dependencies (PostCSS is a peer dependency).

## The problem

Tailwind v4 compiles each CSS file on its own. A component stylesheet that
borrows the design system with `@reference` looks harmless:

```css
/* app/card/card.css */
@reference '../globals.css';

.card {
  @apply font-bold shadow-md rounded-xl;
}
```

But every utility that writes a registered `--tw-*` variable makes Tailwind
re-emit that variable's registration **into this file**:

```css
@layer properties {
  @supports (((-webkit-hyphens: none)) and (not (margin-trim: block))) or (…) {
    *, :before, :after, ::backdrop {
      --tw-font-weight: initial;
      --tw-shadow: 0 0 #0000;
      /* … 13 more … */
    }
  }
}
.card { /* the 5 declarations you asked for */ }
@property --tw-font-weight { syntax: "*"; inherits: false; }
@property --tw-shadow { syntax: "*"; inherits: false; initial-value: 0 0 #0000; }
/* … 13 more @property rules … */
```

Your main stylesheet (`@import "tailwindcss"`) already contains the same
`@property` rules and the same fallback. The duplicates change nothing at
runtime, but every visitor downloads them again with each extra stylesheet.

Measured on a fresh Next.js 16 app (Turbopack), with the `.card` rule above:

|                  | Raw     | gzip  | brotli |
| ---------------- | ------- | ----- | ------ |
| Without plugin   | 2,021 B | 509 B | 432 B  |
| With plugin      | 373 B   | 176 B | 141 B  |

In a production Next.js app with five `@reference` stylesheets (footer,
landing pages, terms), it removed 92 duplicate `@property` rules: 9.4 KB raw
and 1.45 KB brotli. Page rendering was unchanged, verified by comparing
computed styles and pixels before and after.

### Is there an upstream fix?

As of Tailwind CSS **4.3.5**, no.

- The compiler dedupes `@property` only within one file.
- The `polyfills` switch that controls the fallback is not exposed by
  `@tailwindcss/postcss` or `@tailwindcss/vite`. It is turned off only for
  `*.module.css`, and even there the `@property` rules are still emitted.
- [#16774](https://github.com/tailwindlabs/tailwindcss/pull/16774) (4.0.9)
  stopped `@reference` from duplicating theme variables, but not `@property`.
- [#20036](https://github.com/tailwindlabs/tailwindcss/pull/20036) and
  [#20444](https://github.com/tailwindlabs/tailwindcss/pull/20444) touch other
  polyfills.

If Tailwind fixes this upstream, remove the plugin. The check below then
confirms the duplicates stay gone.

## Setup

Add the plugin **after** Tailwind.

### Next.js (Turbopack or webpack)

```js
// postcss.config.mjs
export default {
  plugins: {
    '@tailwindcss/postcss': {},
    'postcss-tailwind-reference-dedupe': {}
  }
}
```

Turbopack loads PostCSS plugins by name, so use the string form shown here,
not an imported function.

### Vite

`@tailwindcss/vite` compiles CSS before Vite's own PostCSS step runs. Add
the plugin to the PostCSS config:

```js
// postcss.config.js
export default {
  plugins: {
    'postcss-tailwind-reference-dedupe': {}
  }
}
```

or inline:

```js
// vite.config.js
import tailwindcss from '@tailwindcss/vite'
import dedupe from 'postcss-tailwind-reference-dedupe'

export default {
  plugins: [tailwindcss()],
  css: { postcss: { plugins: [dedupe()] } }
}
```

By the time PostCSS sees the file it is already Tailwind's output, so the
plugin reads the original file from disk to find `@reference`.

### PostCSS CLI / webpack `postcss-loader` / anything else

```js
// postcss.config.js
module.exports = {
  plugins: [require('@tailwindcss/postcss'), require('postcss-tailwind-reference-dedupe')()]
}
```

## Add the check to CI

The plugin assumes two things. The check verifies both against your build
output:

```bash
npx tailwind-reference-dedupe-check .next/static   # Next.js
npx tailwind-reference-dedupe-check dist           # Vite
```

```
✔ 2 CSS files, 15 --tw-* properties registered once (in .next/static/chunks/2t5982cmvtv2o.css), no duplicates.
```

It scans every `.css` file. The **main stylesheet** is any file containing
`@layer theme`. It fails (exit code 1) when:

| Problem        | Meaning                                                                                                                                                         |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `duplicate`    | A file registers a property the main stylesheet already registers. The plugin is missing from the config, or the file uses `@import "tailwindcss"` instead of `@reference`. |
| `unregistered` | A file uses a `--tw-*` property that **no** file registers. See [When stripping is not safe](#when-stripping-is-not-safe).                                         |
| `no-main`      | No file contains `@layer theme`.                                                                                                                                |

```json
{
  "scripts": {
    "build": "next build && tailwind-reference-dedupe-check .next/static"
  }
}
```

The check also works without the plugin: run it on your current build to see
which stylesheets carry the duplicates. Add `--json` for machine-readable
output, or `--prefix` if you use a different variable prefix.

It is also available as a function:

```js
import { checkCssProperties } from 'postcss-tailwind-reference-dedupe/check'

const result = checkCssProperties({ dir: 'dist' })
// { ok, files, mainFiles, registered, problems: [{ type, file, properties, message }] }
```

## When stripping is not safe

The removed rules are exact copies, so removing them is a no-op **if** both of
these hold:

1. **The main stylesheet is loaded on every page that loads the `@reference`
   sheet.** This is normally true, since the main stylesheet is imported by
   your root layout or entry. Watch out for a second entry point (an iframe
   app, an embed, a separate layout) that loads a component stylesheet but
   not the main one.

2. **The main stylesheet registers every property the `@reference` sheet
   uses.** Tailwind registers a property only for utilities it finds in your
   source files. If `@apply blur-sm` appears only in a `@reference` sheet and
   `blur-sm` is used nowhere else, the main stylesheet has no
   `@property --tw-blur`. The variable then becomes unregistered: it inherits
   into children and has no initial value.

   The check reports this as `unregistered`. The fix is to make the main
   stylesheet generate the utility:

   ```css
   /* globals.css */
   @import 'tailwindcss';
   @source inline("blur-sm");
   ```

   Or exclude that file from the plugin with `isReferenceSheet`.

About the `@layer properties` fallback: it gives browsers without `@property`
support (Safari < 16.4, Firefox < 128) the variables' initial values. The
main stylesheet still ships it, with a `*` selector that covers the whole
page, so removing the copies changes nothing there.

## Options

```js
dedupe({
  // Remove @property rules whose name starts with this. String or array.
  prefix: '--tw-',

  // Also remove `@layer properties` (statement and fallback block).
  removeLayer: true,

  // Which files to strip. Default: the source, or the file on disk,
  // contains an @reference directive (comments ignored).
  isReferenceSheet: ({ source, file }) => boolean,

  // Called once per stripped file.
  onStrip: ({ file, properties }) => console.log(file, properties.length)
})
```

In a `postcss.config` object, pass the options as the value:
`'postcss-tailwind-reference-dedupe': { removeLayer: false }`.

## FAQ

**Does it touch my main stylesheet?** No. Only files that contain an
`@reference` directive are changed. A comment that mentions `@reference`
does not count.

**Does it remove my own `@property` rules?** No. By default only names
starting with `--tw-` are removed.

**CSS Modules?** Yes. Tailwind skips the fallback block for
`*.module.css`, but still repeats the `@property` rules there, and the plugin
removes them.

**Vue / Svelte `<style>` blocks?** Not covered by the test suite yet. The
plugin drops the build tool's query from the file id and reads the component
file from disk. So a component that uses `@reference` in any style block
should be detected, and all of its style blocks are treated as `@reference`
sheets. Run the check on your build to confirm.

**Tailwind v3?** Not needed. v3 has no `@reference` and no `@property`
output.

## How it works

1. The plugin runs on PostCSS's `OnceExit`, after Tailwind.
2. It checks whether the file is an `@reference` sheet. First it looks at the
   original source PostCSS received. Next.js and the PostCSS CLI keep it in
   `root.source.input.css`. If that has no `@reference`, it reads the file
   from disk, which covers Vite.
3. It removes `@property <prefix>*` and `@layer properties` at-rules. Nothing
   else changes.

## License

MIT
