# Hyperion

Hyperion is a TypeScript framework for Discord bots built on discord.js v15. Put your commands, buttons, select menus, modals, and event handlers in folders, and Hyperion discovers them, deploys your commands, and types every interaction context.

Hyperion is in beta until discord.js v15 reaches a stable release; expect breaking changes between beta versions. Requires Node.js 24.17 or newer.

## Quick start

Scaffold a new project with `create-hyperion`. It pins the matching discord.js v15 prerelease and sets up TypeScript or JavaScript, with optional JSX and SQLite support:

```sh
npm create hyperion@beta my-bot
```

Define handlers by default-exporting a `define*()` call from `src/`:

```ts
// src/commands/ping.ts
import { defineCommand } from "@hyperion-js/core";

export default defineCommand({
    data: {
        name: "ping",
        description: "Check whether the bot is responding.",
    },
    run: async ctx => {
        await ctx.reply("Pong!");
    },
});
```

Read the full guide at [hyperion.favteo.com](https://hyperion.favteo.com) or browse its source in [docs/guide/](docs/guide/README.md).

## Workspace

| Path                                                           | Package / App                               | Role                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [packages/core](packages/core/README.md)                       | `@hyperion-js/core`                         | Framework client, handler discovery and deployment, guards, typed input, logging, and CLI.   |
| [packages/jsx](packages/jsx/README.md)                         | `@hyperion-js/jsx`                          | Standalone JSX renderer for embeds, buttons, select menus, layout messages, and modals.      |
| [packages/sqlite](packages/sqlite/README.md)                   | `@hyperion-js/sqlite`                       | Standalone `better-sqlite3` wrapper with schema-validated tables, `sql`, migrations, and KV. |
| [packages/create-hyperion](packages/create-hyperion/README.md) | `create-hyperion`                           | Interactive project scaffolder (`npm create hyperion@beta`).                                 |
| `apps/dev-bot`                                                 | `@hyperion-js/dev-bot` (private)            | Workspace bot exercising all packages together.                                              |
| `apps/docs-site-fumadocs`                                      | `@hyperion-js/docs-site-fumadocs` (private) | Fumadocs site building `docs/guide/` for [hyperion.favteo.com](https://hyperion.favteo.com). |

`@hyperion-js/jsx` and `@hyperion-js/sqlite` have no dependency on `@hyperion-js/core` and can be used with any discord.js or Node.js project.

## Documentation

- **User guide:** [Guide index](docs/guide/README.md) and [Getting started](docs/guide/getting-started.md)
- **Domain and roadmap:** [Glossary](docs/GLOSSARY.md), [Feature list](docs/features.md), and architecture decision records in [docs/adr/](docs/adr/)
- **Contributing and operations:** [Contributor guidance](AGENTS.md), [Coding standards](CODING_STANDARDS.md), [Package development](docs/package-development.md), [CI](docs/ci.md), [Release operations](docs/releases.md), and [Issue tracking](docs/issues.md)

## Development

Install workspace dependencies with pnpm and run the checks without a build step:

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm check
```

See [Package development](docs/package-development.md) for packed-consumer and cache verification, and [Contributor guidance](AGENTS.md) for testing conventions.
