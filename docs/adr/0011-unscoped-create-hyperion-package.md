# Publish `create-hyperion` unscoped

Status: accepted

The project scaffolder publishes to npm under the unscoped name
`create-hyperion` rather than `@hyperion-js/create`, even though Hyperion's
library packages publish under the `@hyperion-js` org scope. Package managers
resolve `npm create hyperion` and `pnpm create hyperion` directly to
`create-hyperion`, matching ecosystem conventions and keeping prerelease
invocation readable (`npm create hyperion@beta` rather than
`npm create @hyperion-js@beta`).

## Considered options

- **Scoped `@hyperion-js/create`.** Stays inside the `@hyperion-js` org
  namespace with uniform tarball naming, but forces the less familiar
  `npm create @hyperion-js` (and `npm create @hyperion-js@beta`) syntax.

## Consequences

- `create-hyperion` is claimed and configured for npm trusted publishing
  independently of the `@hyperion-js` org scope.
- Release and publication tooling (`publish.yml`, `check-release.mjs`, and
  [release operations](../releases.md)) supports both scoped `@hyperion-js/*`
  tarballs and the unscoped `create-hyperion` tarball.
