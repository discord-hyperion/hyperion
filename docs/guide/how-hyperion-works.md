# How Hyperion works

Hyperion initializes your bot in two phases: `HyperionClient.create()` loads, validates, and deploys your handlers before you connect, and an interaction dispatcher routes incoming Discord interactions through a fixed pipeline.

## Startup

```text
HyperionClient.create(options)
  1. Discover   scan src/{commands,buttons,select-menus,modals,events}
  2. Validate   check exports, declarations, routes (fail fast)
  3. Deploy     diff & push commands (when commands option is set)
  4. Ready      attach dispatcher ─▶ call client.login(token)
```

Hyperion scans the five fixed folders under `<root>/src/`, skipping any folder that does not exist. Omitting the `commands` option skips loading and deploying `src/commands/`. Validation finishes before any Discord REST request is sent, and if startup fails at any step, Hyperion destroys the partially initialized client before throwing.

Logging in is separate (`await client.login(token)`) so you can attach additional listeners, open a database, or inspect loaded registries before connecting to the Discord gateway.

## Interaction pipeline

```text
Discord interaction
 ├─ Autocomplete ──▶ autocomplete() ──▶ respond([]) fallback
 ├─ Unmatched
 │   ├─ Command ───▶ errorResponse() or ephemeral unavailable reply
 │   └─ Component ─▶ ignored (for your own collectors/listeners)
 └─ Matched handler
     1. params   decode & validate custom ID ─▶ ctx.params tuple
     2. guards   parent ─▶ group ─▶ handler
     │            └─ false ─▶ onFail(), errorResponse(), or description
     3. defer    deferReply() or deferUpdate() (if handler defer set)
     4. input    validate schema ─▶ resolve() ─▶ ctx.input tuple
     5. run()    your handler replies, updates, or shows a modal

     Thrown error at any step ─▶ logged + errorResponse() or built-in
```

On component handlers, `params` decode and validate before `guards` run, which is why [`paramOwner()`](custom-ids.md#verifying-ownership) can inspect `ctx.params`. By contrast, deferral and `input` run after `guards`, so rejected users never trigger deferrals or database lookups in `input.resolve`.

Guard rejections stop execution immediately. Validation failures in `params` or `input.schema` do not stop execution: Hyperion skips `input.resolve` and passes `[issues, undefined]` to `run()` so your handler decides what to reply. Handler definitions are shared and stateless, and every interaction receives a fresh `ctx` containing `client`, `interaction`, `logger`, and (on every interaction except autocomplete) `reply`.

## Responding and automatic deferring

Every repliable context—including guards and input resolvers—provides `ctx.reply()`, which always resolves to the sent `Message`:

```ts fragment
const initial = await ctx.reply("Working on it…");
const followUp = await ctx.reply({ content: "Done!", ephemeral: false });
```

How `ctx.reply()` sends depends on the interaction's state:

| Interaction state                       | What `ctx.reply()` calls                    |
| --------------------------------------- | ------------------------------------------- |
| Not acknowledged yet                    | `interaction.reply()` (with `withResponse`) |
| Reply deferral pending                  | `interaction.editReply()`                   |
| Already replied, or update acknowledged | `interaction.followUp()`                    |

Calls within one invocation run in order, so `Promise.all([ctx.reply(a), ctx.reply(b)])` sends one initial response followed by one follow-up. `ctx.reply()` never edits an already-sent response or the source message; keep `ctx.interaction.editReply()` for replacing a sent reply, `ctx.interaction.update()` for editing the source message, and `ctx.interaction.showModal()` for opening a modal. See the discord.js guide on [response methods](https://discordjs.guide/legacy/slash-commands/response-methods) for platform rules.

### Visibility and layout messages

Responses default to ephemeral on every executable handler. Set `ephemeral: false` on a handler to make its responses and reply deferrals public by default; parent and group definitions do not set or inherit `ephemeral` or `defer`.

Pass `ephemeral` on a `ctx.reply()` payload to override the handler's default before anything is sent or on any follow-up. Overriding `ephemeral` throws only when a pending reply deferral already fixed the opposite visibility. TypeScript rejects `Ephemeral` and `IsComponentsV2` in `flags`, while other flags (such as `SuppressEmbeds` or `SuppressNotifications`) pass through.

Hyperion detects [layout messages](jsx/layout-messages.md) automatically when `components` includes a layout component (container, text display, section, media gallery, separator, file, or thumbnail) and sets `IsComponentsV2` for you. Combining `content` or `embeds` with layout components is a type error. Payloads returned by `@hyperion-js/jsx`'s `renderMessage()` are accepted directly.

### Automatic deferring

Commands, subcommands, context-menu commands, buttons, select menus, and modals accept `defer` and `ephemeral` on the handler itself:

```ts fragment
export default defineCommand({
    command,
    defer: true, // Calls deferReply() using the handler's ephemeral (true by default)
    ephemeral: false, // Defers publicly and defaults ctx.reply() to public
    input,
    run: async ctx => {
        await ctx.reply("Done!");
    },
});
```

On buttons, select menus, and modals opened from a message, `defer: "update"` calls `deferUpdate()` and uses `ephemeral` as the default visibility for follow-ups sent with `ctx.reply()`. Automatic deferring runs after guards pass and skips if a guard already acknowledged the interaction. `defer: "update"` is rejected on commands and fails at the `defer` stage on modals opened from a slash command.

## Handling errors

If params decoding, a guard, deferral, input validation, a resolver, or `run()` throws an exception, Hyperion catches it, logs the error with its `stage`, and sends an error response so internal details are never exposed to users. Without a custom hook, Hyperion sends built-in ephemeral text using the interaction's state:

| Interaction state when the error occurred | What Hyperion sends           |
| ----------------------------------------- | ----------------------------- |
| Not acknowledged yet                      | An ephemeral reply            |
| Reply deferral pending                    | An edit to the deferred reply |
| Already replied, or update acknowledged   | An ephemeral follow-up        |

When a deferred reply has already been edited into a [layout message](jsx/layout-messages.md), Discord forbids editing plain `content` onto it, so the built-in response falls back to an ephemeral follow-up.

To customize unavailable, guard-rejected, and failed responses across your bot, pass `errorResponse` to `HyperionClient.create()`:

```ts fragment
const client = await HyperionClient.create({
    name: "MyBot",
    discord: { intents: ["Guilds"] },
    errorResponse: async (ctx, failure) => {
        if (failure.kind === "unavailable") {
            await ctx.reply("That command is no longer available.");
        } else if (failure.kind === "rejected") {
            await ctx.reply(failure.guard.description);
        } else {
            await ctx.reply(`Something went wrong during ${failure.stage}.`);
        }
    },
});
```

Inside `errorResponse`, `ctx.reply()` defaults to ephemeral regardless of the handler's `ephemeral` setting. A guard's own `onFail()` still takes precedence over `errorResponse`. If `errorResponse` throws, Hyperion logs the hook failure and sends the built-in response; if sending the built-in response also fails (for example, because the interaction expired), Hyperion logs and swallows that failure.

## Unmatched interactions

Unmatched commands and unmatched components behave differently:
- **Unmatched commands** (such as a stale command still registered in Discord) invoke `errorResponse` with `{ kind: "unavailable" }`, or receive the built-in ephemeral _"This command is no longer available."_ reply.
- **Unmatched buttons, select menus, and modals** are ignored silently so your own discord.js collectors and event listeners can handle them. Never let both a collector and a Hyperion handler acknowledge the same custom ID.
