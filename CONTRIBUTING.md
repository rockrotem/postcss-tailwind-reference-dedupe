# Contributing

Thanks for helping. Bug reports with a minimal stylesheet are the most useful
contribution.

## Setup

```bash
npm install
npm test        # node:test; real Tailwind CSS, PostCSS and Vite builds
```

Node.js 20 or newer. The tests use no network.

## Pull requests

- One change per pull request, with a test that fails without it.
- Keep the package dependency-free: PostCSS stays a peer dependency.
- Update `README.md` when behaviour or options change, and add a line to
  `CHANGELOG.md` under an "Unreleased" heading.
- CI runs the tests on Node.js 20, 22 and 24; all three must pass.

## What belongs here

The plugin removes rules that are **exact duplicates** of what the main
stylesheet already ships. A change that could remove a rule that is not a
duplicate needs a matching check in `check.mjs`, so users find out at build
time.

## Releasing (maintainer)

1. Bump `version` in `package.json` and move the changelog entries under it.
2. Merge, then tag the merge commit: `git tag v0.2.0 && git push origin v0.2.0`.
3. The `Release` workflow tests, publishes to npm and creates the GitHub Release.
