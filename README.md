# Hyperion

Hyperion is a TypeScript framework for Discord bots built on discord.js v15. Put your commands, buttons, select menus, modals, and event handlers in folders, and Hyperion discovers them, deploys your commands, and types every interaction context.

Hyperion is in beta until discord.js v15 reaches a stable release; expect breaking changes between beta versions. Requires Node.js 24.17 or newer.

## Quick start

Scaffold a new project with `create-hyperion`. It pins the matching discord.js v15 prerelease and sets up TypeScript or JavaScript, with optional JSX and SQLite support:

```sh
npm create hyperion@beta my-bot
```

Define handlers by default-exporting a `define*()` call from `src/`. Hyperion infers `ctx.options` directly from `data`, so required options are non-optional, choices narrow to literal types, and entity options resolve to discord.js objects. `ctx.reply()` defaults to ephemeral and handles initial replies, deferred edits, and follow-ups:

```ts
// src/commands/ticket.ts
import { defineCommand } from "@hyperion-js/core";
import { ApplicationCommandOptionType } from "discord.js";

export default defineCommand({
    data: {
        name: "ticket",
        description: "Open a support ticket.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "subject",
                description: "What you need help with",
                required: true,
            },
            {
                type: ApplicationCommandOptionType.String,
                name: "priority",
                description: "Ticket priority",
                choices: [
                    { name: "Normal", value: "normal" },
                    { name: "Urgent", value: "urgent" },
                ],
            },
        ],
    },
    run: async ctx => {
        // Inferred from `data`: string and "normal" | "urgent" | undefined
        const { subject, priority = "normal" } = ctx.options;

        // Ephemeral by default; pass { content, ephemeral: false } for a public reply.
        await ctx.reply(`Opened ${priority} ticket: ${subject}`);
    },
});
```

### Layout messages

Build layout messages (Discord's Components V2), embeds, buttons, select menus, and modals with `@hyperion-js/jsx`. Calling `renderMessage()` returns plain Discord API data with the layout flag set, ready to pass straight to `ctx.reply()` in Hyperion or `interaction.reply()` in plain discord.js. It works standalone without React or the core framework:

```tsx
import {
    Button,
    Container,
    H2,
    renderMessage,
    Section,
    Subtext,
    TextDisplay,
} from "@hyperion-js/jsx";

export const ticketCard = (subject: string, priority: "normal" | "urgent") =>
    renderMessage(
        <Container accent={0x5865f2}>
            <Section
                accessory={
                    <Button customId="ticket.claim" style="primary">
                        Claim
                    </Button>
                }
            >
                <TextDisplay>
                    <H2>{subject}</H2>
                    Priority: {priority}
                    <Subtext>Click Claim to assign this ticket.</Subtext>
                </TextDisplay>
            </Section>
        </Container>,
    );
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
