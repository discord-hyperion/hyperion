# @hyperion-js/core

Hyperion is a TypeScript framework for Discord bots built on discord.js v15.
Define commands, buttons, select menus, modals, events, and guards with
functions, and Hyperion discovers them, deploys your commands, and types every
interaction context.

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

Hyperion infers `ctx.options` directly from `data` without `.getString()` calls or casts: required options are non-optional, choices narrow to literal unions, and entity options resolve to discord.js objects. `ctx.reply()` defaults to ephemeral and calls `reply()`, `editReply()`, or `followUp()` based on the interaction state.

## Typed custom IDs

Pass small identifiers through buttons, select menus, and modals with `defineParams()`. Hyperion encodes values into the custom ID (checking Discord's 100-character limit) and decodes and validates them with any [Standard Schema](https://standardschema.dev) library (such as Valibot or Zod) before guards and `run()` execute:

```ts
// src/buttons/close-ticket.ts
import { defineButton, defineParams, paramOwner } from "@hyperion-js/core";
import { ButtonStyle, ComponentType } from "discord.js";
import * as v from "valibot";

export const closeTicketId = defineParams({
    id: "ticket.close",
    keys: ["ticketId", "owner"],
    schema: v.object({ ticketId: v.string(), owner: v.string() }),
});

export default defineButton({
    params: closeTicketId,
    data: {
        type: ComponentType.Button,
        style: ButtonStyle.Danger,
        label: "Close",
    },
    guards: [paramOwner("owner")],
    run: async ctx => {
        const [issues, params] = ctx.params;

        if (issues) {
            await ctx.reply("This button is out of date.");
            return;
        }

        await ctx.interaction.update({
            content: `Closed ticket #${params.ticketId}.`,
            components: [],
        });
    },
});
```

## Setup

Hyperion is in beta until discord.js v15 reaches a stable release; expect
breaking changes between beta versions. You'll need Node.js 24.17 or newer.

The quickest way to start a project with the matching `discord.js` v15
prerelease is `create-hyperion`:

```sh
npm create hyperion@beta my-bot
```

Or install `@hyperion-js/core@beta` directly alongside the exact `discord.js`
prerelease declared in this package's `peerDependencies`. The published package
ships ESM JavaScript with TypeScript declarations; CommonJS callers can use
dynamic `import()`.

## Learn more

- [Getting started](https://hyperion.favteo.com/getting-started/)
- [Commands](https://hyperion.favteo.com/commands/)
- [Buttons](https://hyperion.favteo.com/buttons/), [Select menus](https://hyperion.favteo.com/select-menus/), and [Modals](https://hyperion.favteo.com/modals/)
- [Data in custom IDs](https://hyperion.favteo.com/custom-ids/)
- [Guards](https://hyperion.favteo.com/guards/) and [Typed input](https://hyperion.favteo.com/input/)
- [JSX views (`@hyperion-js/jsx`)](https://hyperion.favteo.com/jsx/) and [CLI generator (`hyperion add`)](https://hyperion.favteo.com/cli/)
