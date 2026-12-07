# Security policy

## Supported versions

Only the latest release gets fixes.

## Reporting a vulnerability

Please do not open a public issue. Report it privately through GitHub:
https://github.com/rockrotem/postcss-tailwind-reference-dedupe/security/advisories/new

You'll get an answer within a week. Include the package version, your Tailwind
CSS, bundler and Node.js versions, and the smallest stylesheet or config that
shows the problem.

This plugin only removes CSS rules at build time and runs no code in the
browser. The most likely real-world problem is it removing a rule it should
not; please report that as a normal bug.
