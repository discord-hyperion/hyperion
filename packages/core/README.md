# @hyperion-js/core

Hyperion is a TypeScript framework for Discord bots built on discord.js v15.
Define commands, buttons, select menus, modals, events, and guards with
functions, and Hyperion discovers them, deploys your commands, and types every
interaction context.

```ts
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
- [Guards](https://hyperion.favteo.com/guards/) and [Typed input](https://hyperion.favteo.com/input/)
- [CLI generator (`hyperion add`)](https://hyperion.favteo.com/cli/)
