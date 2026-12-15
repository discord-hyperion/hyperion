# Issue tracking

GitHub issues hold actionable reports: bugs, feature requests, and documentation
problems. The roadmap stays in [the feature list](features.md); usage questions go
to [Discussions Q&A](https://github.com/discord-hyperion/hyperion/discussions/categories/q-a).

## Opening issues

Blank issues are disabled. The [issue forms](../.github/ISSUE_TEMPLATE/) collect
what triage needs and apply a type label plus `triage`:

| Form            | Labels                    | Asks for                                          |
| --------------- | ------------------------- | ------------------------------------------------- |
| Bug report      | `bug`, `triage`           | Package, behavior, reproduction, output, versions |
| Feature request | `enhancement`, `triage`   | Package, problem, proposed API, alternatives      |
| Documentation   | `documentation`, `triage` | Page and what is wrong or missing                 |

## Labels

| Label                                      | Meaning                                               |
| ------------------------------------------ | ----------------------------------------------------- |
| `bug`, `enhancement`, `documentation`      | Issue type, set by the form                           |
| `triage`                                   | Not yet reviewed by a maintainer                      |
| `core`, `jsx`, `sqlite`, `create-hyperion` | Affected package                                      |
| `needs repro`                              | Waiting on the reporter for a reproduction or details |
| `blocked`                                  | Waiting on an upstream change, such as discord.js     |
| `good first issue`, `help wanted`          | Open to outside contributors                          |
| `duplicate`, `invalid`, `wontfix`          | Close reason                                          |

## Triage

1. Replace `triage` with a package label, and add `needs repro` if the report
   can't be reproduced from what it gives.
2. For a bug or documentation problem, leave the issue open until a pull request
   fixes it. The pull request body says `Fixes #N`, so merging closes the issue.
3. For a feature request, decide in the issue thread. Accepted work becomes a
   bullet in [the feature list](features.md) in a pull request that references the
   issue; close the issue as completed with a link to that pull request.
   Declined requests close as not planned with a short reason.
4. A question filed as an issue moves to Discussions with GitHub's
   "Convert to discussion" action.
