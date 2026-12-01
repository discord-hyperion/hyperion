# Select menus

Select-menu handlers work like [button handlers](buttons.md). When you provide a `template`, Hyperion infers the menu kind from `template.type`; without a template, pass `componentType` explicitly. Handlers in `src/select-menus/` match message select menus only; select menus inside a modal are handled by the [modal handler](modals.md). See the discord.js guide on [select menus](https://discordjs.guide/legacy/interactive-components/select-menus) for an overview of Discord's menu types.

## Defining a string select menu

Place select-menu handlers in `src/select-menus/`:

```ts
// src/select-menus/choose-colour.ts
import { defineSelectMenu } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSelectMenu({
    template: {
        type: ComponentType.StringSelect,
        customId: "colour.choose",
        placeholder: "Choose a colour",
        options: [
            { label: "Blue", value: "blue" },
            { label: "Green", value: "green" },
        ],
    },
    run: async ctx => {
        await ctx.interaction.update({
            content: `You chose ${ctx.values[0]}.`,
        });
    },
});
```

With a discord.js camelCase `StringSelect` template, `ctx.values` is typed as a readonly array of the declared option values (`readonly ("blue" | "green")[]`). Select-menu handlers without a camelCase string-select template omit `ctx.values`; read `ctx.interaction.values` or the resolved entity collections (`users`, `roles`, `channels`) instead.

Select-menu handlers accept these options:

| Option          | Purpose                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| `template`      | Optional menu template. Supplies both `componentType` (from `template.type`) and `customId` (omit for `params`). |
| `componentType` | Required menu type from `ComponentType` when you do not provide a template (omit when `template` is set).        |
| `customId`      | Fixed custom ID to match when you do not provide a template.                                                     |
| `params`        | Typed parameter definition for dynamic custom IDs. See [Data in custom IDs](custom-ids.md).                      |
| `defer`         | Optional automatic `deferReply()` (`true`) or `deferUpdate()` (`"update"`) after guards.                         |
| `ephemeral`     | Default visibility for `ctx.reply()` and reply deferrals (`true` by default).                                    |
| `input`         | Optional schema to validate selected values. See [Validating selected values](#validating-selected-values).      |
| `guards`        | Checks that run before `run()`. See [Guards](guards.md).                                                         |
| `run`           | Function executed when a user makes a selection.                                                                 |

Set either `template` or `customId` + `componentType`, never both. Dispatch matches both the custom ID and the menu type, and all five select-menu types share `client.selectMenus`, so every select-menu handler must have a unique custom ID across all menu types.

## User, role, mentionable, and channel menus

Set `template.type` (or `componentType` without a template) to match the menu kind you want to handle, and Hyperion narrows `ctx.interaction` to that menu type:

| `ComponentType`                   | Value passed to `ctx.input`                 |
| --------------------------------- | ------------------------------------------- |
| `ComponentType.StringSelect`      | Selected option value strings               |
| `ComponentType.UserSelect`        | Selected user snowflake ID strings          |
| `ComponentType.RoleSelect`        | Selected role snowflake ID strings          |
| `ComponentType.MentionableSelect` | Selected user and role snowflake ID strings |
| `ComponentType.ChannelSelect`     | Selected channel snowflake ID strings       |

```ts fragment
export default defineSelectMenu({
    template: {
        type: ComponentType.UserSelect,
        customId: "user.choose",
        placeholder: "Choose a user",
    },
    run: async ctx => {
        const names = ctx.interaction.users.map(user => user.username);

        await ctx.interaction.update({
            content: `Selected: ${names.join(", ")}`,
        });
    },
});
```

## Sending a menu

Select-menu templates work the same way as [button templates](buttons.md#sending-the-button): call `ctx.client.selectMenus.build()` to get a fresh Discord API copy of the shared template:

```ts fragment
await ctx.reply({
    content: "Pick a colour.",
    components: [
        {
            type: ComponentType.ActionRow,
            components: [ctx.client.selectMenus.build("colour.choose")],
        },
    ],
});
```

## Validating selected values

Selected values arrive from the user's Discord client, so an old message or modified request can submit values your menu no longer offers. Pass `input` with a schema to validate `ctx.interaction.values` before using them, just like [typed input](input.md):

```ts fragment
export default defineSelectMenu({
    customId: "colour.choose",
    componentType: ComponentType.StringSelect,
    input: {
        // The schema receives the selected values as an array of strings.
        schema: v.pipe(v.array(v.picklist(["blue", "green"])), v.length(1)),
    },
    run: async ctx => {
        const [issues, colours] = ctx.input;

        if (issues) {
            await ctx.reply("That colour is not on the list.");

            return;
        }

        await ctx.interaction.update({ content: `You chose ${colours[0]}.` });
    },
});
```

When a menu allows empty selections (`minValues` of `0`), clearing the menu passes `[]` to the schema. Set `defer: "update"` on the handler to call `deferUpdate()` automatically before validation (see [Responding and automatic deferring](how-hyperion-works.md#responding-and-automatic-deferring)). To map selected entity IDs into resolved discord.js objects without extra fetches, read `ctx.interaction.users`, `ctx.interaction.roles`, or `ctx.interaction.channels` inside [`input.resolve`](input.md#resolving-values).

## Carrying data in the custom ID

A select menu can carry data decided when sending the menu, such as a ticket ID for an "Assign to" menu, in its custom ID. Decoded values arrive in `ctx.params`, separate from the values the user selected. See [Data in custom IDs](custom-ids.md).

## Guards

Guards on select menus follow the same rules as on [buttons](buttons.md#guards): guards on the command that sent the menu do not protect later selections.
