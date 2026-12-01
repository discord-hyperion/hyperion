# Modals

A modal handler runs when a user submits a Discord modal form. Hyperion routes each submission to the handler matching the modal's custom ID. See the discord.js guide on [modals](https://discordjs.guide/legacy/interactions/modals) for an overview of Discord modals.

## Defining a modal handler

Place modal handlers in `src/modals/`. The `template` holds plain discord.js or Discord API modal data:

```ts
// src/modals/submit-feedback.ts
import { defineModal } from "@hyperion-js/core";
import { ComponentType, TextInputStyle } from "discord.js";

export default defineModal({
    template: {
        customId: "feedback.submit",
        title: "Feedback",
        components: [
            {
                type: ComponentType.Label,
                label: "Your feedback",
                component: {
                    type: ComponentType.TextInput,
                    customId: "feedback.message",
                    style: TextInputStyle.Paragraph,
                },
            },
        ],
    },
    run: async ctx => {
        const message = ctx.values["feedback.message"];

        await ctx.reply(
            `Thanks! You submitted ${message.length} characters of feedback.`,
        );
    },
});
```

When a modal declares a discord.js camelCase `template`, Hyperion infers `ctx.values` keyed by each modal control's `customId` (`string` for text inputs, `readonly OptionValue[]` for string selects and checkbox groups, `readonly string[]` for entity selects, `readonly Attachment[]` for file uploads, `OptionValue` or `OptionValue | null` for radio groups, and `boolean` for checkboxes). Raw Discord API templates (including JSX `renderModal()` output) and untemplated handlers omit `ctx.values`.

Modal handlers accept these options:

| Option      | Purpose                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------- |
| `template`  | Optional form template. Its custom ID becomes the handler's custom ID (omit for `params`).                    |
| `customId`  | Fixed custom ID to match when you do not provide a template.                                                  |
| `params`    | Typed parameter definition for dynamic custom IDs. See [Passing data with params](#passing-data-with-params). |
| `defer`     | Optional automatic `deferReply()` (`true`) or `deferUpdate()` (`"update"`) after guards.                      |
| `ephemeral` | Default visibility for `ctx.reply()` and reply deferrals (`true` by default).                                 |
| `input`     | Optional schema for submitted modal controls. See [Validating modal controls](#validating-modal-controls).    |
| `guards`    | Checks that run before `run()`. See [Guards](guards.md).                                                      |
| `run`       | Function executed on each submission.                                                                         |

`template` is optional even when using `input`—Hyperion reads modal controls directly from the submitted interaction—but keeping a template next to the schema keeps modal-control custom IDs and validation rules in one file.

## Showing the modal

Modal templates work like [button templates](buttons.md#sending-the-button): call `ctx.client.modals.build()` from a command, button, or select-menu handler to get a fresh copy of the template:

```ts fragment
await ctx.interaction.showModal(ctx.client.modals.build("feedback.submit"));
```

Because `build()` returns an independent copy, you can pre-fill modal controls for one user without affecting other users.

> [!WARNING]
> `showModal()` acknowledges the opening interaction. Never reply or set `defer` on the command or component handler that opens the modal. Setting `defer` on the modal handler itself applies to the later submission, not opening the form.

When a modal is opened from a button or select menu rather than a slash command, `ctx.interaction.isFromMessage()` returns `true` and lets you update the source message directly (or set `defer: "update"` on the modal handler). Using `defer: "update"` on a modal opened from a slash command fails at the `defer` stage.

## Validating modal controls

Instead of reading submitted modal controls manually from `ctx.interaction.components`, pass an `input` schema to receive validated, typed values in `ctx.input`:

```ts fragment
// todoForm has the custom ID "todo.create", which becomes the handler's custom ID.
export default defineModal({
    template: todoForm,
    input: {
        schema: v.object({
            title: v.pipe(v.string(), v.trim(), v.minLength(1)),
        }),
    },
    run: async ctx => {
        const [issues, value] = ctx.input;

        if (issues) {
            await ctx.reply(issues.map(issue => issue.message).join("\n"));

            return;
        }

        await ctx.reply(`Created "${value.title}".`);
    },
});
```

Hyperion passes an object to the schema with one key per modal control, named by that control's custom ID:

| Modal control                 | Value passed to the schema                                            |
| ----------------------------- | --------------------------------------------------------------------- |
| Text input                    | String, or `""` if left empty                                         |
| Select menu or checkbox group | Array of selected values or Discord IDs (`[]` if optional and empty)  |
| File upload                   | Array of discord.js `Attachment` objects (`[]` if optional and empty) |
| Radio group                   | Selected value, or `null`                                             |
| Checkbox                      | `true` or `false`                                                     |

Dotted control custom IDs (such as `"feedback.message"`) become literal flat keys on the object rather than nested objects. Duplicate control custom IDs in the same submission fail input processing when `input` is configured. To convert selected IDs into fetched users, roles, or database records, add a `resolve` function; see [Resolving values](input.md#resolving-values).

## Passing data with params

When a user submits a modal, the handler that opened it has already finished. Encode identifiers such as the target ticket ID in the modal's custom ID with `params`:

```ts fragment
export const renameTicketFormId = defineParams({
    id: "ticket.rename-form",
    keys: ["ticketId", "owner"],
    schema: v.object({ ticketId: v.string(), owner: v.string() }),
});

export default defineModal({
    params: renameTicketFormId,
    template: renameForm, // Must omit customId; params supplies it
    input,
    guards: [paramOwner("owner")],
    run: async ctx => {
        const [paramIssues, params] = ctx.params;
        const [inputIssues, value] = ctx.input;

        if (paramIssues || inputIssues) {
            await ctx.interaction.reply({
                content: "That form submission is invalid or out of date.",
                flags: MessageFlags.Ephemeral,
            });

            return;
        }

        await ctx.interaction.reply(
            `Renamed ticket ${params.ticketId} to "${value.title}".`,
        );
    },
});

// Inside the button or command that opens the modal:
await ctx.interaction.showModal(
    ctx.client.modals.build(renameTicketFormId, params),
);
```

Hyperion validates `params` before guards run, so `paramOwner("owner")` verifies the submitting user before `input` or `run()` executes. If `params` fail validation and guards still allow execution, `input` still runs so `run()` receives both tuples. See the [interaction pipeline](how-hyperion-works.md#interaction-pipeline) and [Data in custom IDs](custom-ids.md).

## Guards

Guards on the command or button that opened a modal do not run when the modal is submitted. Attach guards to the modal handler itself: the opener's guards control who can open the form, and the modal's guards verify permissions again on submission in case roles changed while the form was open.

`client.modals` has its own custom-ID namespace separate from buttons and select menus. For how Hyperion handles rejected guards and thrown errors, see [Handling errors](how-hyperion-works.md#handling-errors).
