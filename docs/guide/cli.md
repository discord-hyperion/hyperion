# CLI generator

The `hyperion` command-line tool generates command, button, select-menu, modal, and event handler files inside a Hyperion project. It ships with `@hyperion-js/core`, so you can run it through your package manager without installing a separate package.

```sh
npx hyperion add command tools.echo --option text:string:required:autocomplete
```

That command creates `src/commands/[tools]/index.ts` (if missing) and `src/commands/[tools]/echo.ts`, then prints each created path along with the placeholders left to fill in.

## Finding the project and language

Run `hyperion` from anywhere inside your bot directory. Hyperion walks up to the nearest `package.json` listing `@hyperion-js/core` in `dependencies` or `devDependencies` and writes files under `<root>/src/`. Pass `--root <dir>` to target another directory.

Hyperion detects the language from your project root:
- A `tsconfig.json` in the project root selects TypeScript (`.ts`, or `.tsx` with `--jsx`).
- Otherwise Hyperion selects JavaScript (`.js`, or `.jsx` with `--jsx`). JavaScript projects must set `"type": "module"` in `package.json`.
- Pass `--ts` or `--js` to override detection. Every generated `.jsx` file starts with the `@jsxRuntime` and `@jsxImportSource` pragmas `tsx` requires for `@hyperion-js/jsx`.

## Global flags

Every `hyperion add` subcommand accepts these flags:

| Flag                   | Effect                                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `--root <dir>`         | Override the detected project root.                                                                              |
| `--ts`, `--js`         | Force TypeScript or JavaScript output (passing both is an error).                                                |
| `--jsx`                | Generate `.tsx` or `.jsx` files (parent and group `index` files stay `.ts` or `.js`).                            |
| `--dry-run`            | Print planned paths, placeholders, and full file contents without writing anything.                              |
| `--force`              | Overwrite the main generated file if it already exists; never overwrites existing parent or group `index` files. |
| `--description <text>` | Set the description (1–100 characters) on a chat-input command or subcommand.                                    |

## Generating commands

Use dots in the invocation name to nest subcommands and subcommand groups (see [Commands](commands.md) for how folders map to slash commands):

```sh
npx hyperion add command ping --public
npx hyperion add command tools.echo --option text:string:required:autocomplete
npx hyperion add command tools.runtime.version --category dev
```

- One part (`ping`) creates `src/commands/ping.ts` with `defineCommand()`.
- Two parts (`tools.echo`) creates `src/commands/[tools]/echo.ts` with `defineSubcommand()`, plus `src/commands/[tools]/index.ts` with `defineParentCommand()` when missing.
- Three parts (`tools.runtime.version`) creates `src/commands/[tools]/{runtime}/version.ts`, plus any missing parent or group `index` files.

If a `[parent]` folder already exists anywhere under `src/commands/` (such as `src/commands/(dev)/[tools]`), Hyperion reuses that folder and its `{group}` folders instead of creating a duplicate. Passing `--category` that disagrees with an existing parent's location fails without writing.

For user and message context-menu commands, pass `--type user` or `--type message`. Dots and spaces stay in the command name and turn into hyphens in the filename (`"Inspect User"` becomes `inspect-user.ts`):

```sh
npx hyperion add command "Inspect User" --type user --category context-menus
```

| Flag                | Values                                                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--type`            | `chat` (default), `user`, `message`. `--option` and `--description` apply only to `chat`.                                                                                                                                                                        |
| `--category <name>` | Wrap the outermost folder in `(name)`.                                                                                                                                                                                                                           |
| `--option <spec>`   | Repeatable `name:type[:required][:autocomplete]`. Types: `string`, `integer`, `number`, `boolean`, `user`, `channel`, `role`, `mentionable`, `attachment`. `autocomplete` applies only to `string`, `integer`, and `number`. Required options are ordered first. |
| `--guard <name>`    | Repeatable: `ownerOnly` or `guildOnly`.                                                                                                                                                                                                                          |
| `--public`          | Set `ephemeral: false`.                                                                                                                                                                                                                                          |
| `--defer`           | Set `defer: true`.                                                                                                                                                                                                                                               |

Here is a generated standalone command with `--description` and `--guard`:

```ts
import { defineCommand, ownerOnly } from "@hyperion-js/core";

export default defineCommand({
    data: {
        name: "ping",
        description: "Check latency.",
    },
    guards: [ownerOnly],
    run: async ctx => {
        await ctx.reply("/ping is not implemented yet.");
    },
});
```

## Generating buttons, select menus, and modals

Pass the custom ID as the name. Hyperion converts dots to hyphens in the filename (so `ticket.close` becomes `ticket-close.ts`) because discovery ignores `.test.*`, `.spec.*`, and `.d.ts` files. Pass `--file <name>` to choose another filename.

```sh
npx hyperion add button profile.refresh --defer-update
npx hyperion add button ticket.close --params ticketId,owner
npx hyperion add select-menu role.choose --type role
npx hyperion add modal feedback.submit
```

Without `--params`, the handler carries its custom ID in `data`. With `--params a,b`, Hyperion exports a `defineParams()` definition with string fields and omits `customId` from `data` (see [Data in custom IDs](custom-ids.md)). Hyperion selects `valibot`, `zod`, or `arktype` from `package.json`; pass `--schema <lib>` if none or more than one is listed. String select menus start with two placeholder options, and modals start with one labelled short text input.

| Flag                        | Applies to                  | Values                                                             |
| --------------------------- | --------------------------- | ------------------------------------------------------------------ |
| `--file <name>`             | All three                   | Override the filename without extension.                           |
| `--params <a,b>`            | All three                   | Comma-separated param keys for `defineParams()`.                   |
| `--schema <lib>`            | All three (with `--params`) | `valibot`, `zod`, or `arktype`.                                    |
| `--type <type>`             | `select-menu`               | `string` (default), `user`, `role`, `mentionable`, or `channel`.   |
| `--guard <name>`            | All three                   | Repeatable: `ownerOnly` or `guildOnly`.                            |
| `--public`                  | All three                   | Set `ephemeral: false`.                                            |
| `--defer`, `--defer-update` | All three                   | Set `defer: true` or `defer: "update"` (passing both is an error). |

## Generating event handlers

Pass the Discord client event name and an optional filename (which defaults to the camelCase event name):

```sh
npx hyperion add event message-create
npx hyperion add event CLIENT_READY 20-details --once
```

Hyperion accepts camelCase (`messageCreate`), `SCREAMING_SNAKE_CASE` (`MESSAGE_CREATE`), and kebab-case (`message-create`), writing to `src/events/<event>/<file>.ts` with `event: Events.<Name>` (see [Events](events.md)). Unknown event names fail with close-match suggestions. Pass `--once` to set `once: true`.

## Safety rules

- **Create only:** Hyperion validates every flag, path, and duplicate before writing any file. A failure leaves the disk unchanged.
- **No silent collisions:** Creating `ping.ts` fails if `[ping]/` or another `ping.ts` exists in any category, and creating `[ping]/sub.ts` fails if `ping.ts` exists.
- **No prompts:** Missing or invalid flags exit non-zero with an error naming the flag. Run `hyperion --help` or `hyperion add --help` for the full reference.
