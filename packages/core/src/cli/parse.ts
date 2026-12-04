import { parseArgs } from "node:util";
import { CliError } from "./errors.ts";

export type HandlerKind =
    | "command"
    | "button"
    | "select-menu"
    | "modal"
    | "event";

export type CommandKindType = "chat" | "user" | "message";
export type SelectMenuKindType =
    | "string"
    | "user"
    | "role"
    | "mentionable"
    | "channel";
export type BuiltinGuardName = "ownerOnly" | "guildOnly";
export type SchemaLibrary = "valibot" | "zod" | "arktype";
export type CommandOptionTypeName =
    | "string"
    | "integer"
    | "number"
    | "boolean"
    | "user"
    | "channel"
    | "role"
    | "mentionable"
    | "attachment";

export type ParsedCommandOption = {
    readonly name: string;
    readonly type: CommandOptionTypeName;
    readonly required: boolean;
    readonly autocomplete: boolean;
};

export type CommonAddOptions = {
    readonly root?: string;
    readonly languageOverride?: "ts" | "js";
    readonly jsx: boolean;
    readonly dryRun: boolean;
    readonly force: boolean;
};

export type AddCommandRequest = CommonAddOptions & {
    readonly kind: "command";
    readonly name: string;
    readonly commandType: CommandKindType;
    readonly description?: string;
    readonly category?: string;
    readonly options: readonly ParsedCommandOption[];
    readonly guards: readonly BuiltinGuardName[];
    readonly isPublic: boolean;
    readonly defer: boolean;
};

export type ComponentBaseRequest = CommonAddOptions & {
    readonly name: string;
    readonly file?: string;
    readonly params?: readonly string[];
    readonly schema?: SchemaLibrary;
    readonly guards: readonly BuiltinGuardName[];
    readonly isPublic: boolean;
    readonly defer: false | true | "update";
};

export type AddButtonRequest = ComponentBaseRequest & {
    readonly kind: "button";
};

export type AddSelectMenuRequest = ComponentBaseRequest & {
    readonly kind: "select-menu";
    readonly selectType: SelectMenuKindType;
};

export type AddModalRequest = ComponentBaseRequest & {
    readonly kind: "modal";
};

export type AddEventRequest = CommonAddOptions & {
    readonly kind: "event";
    readonly event: string;
    readonly file?: string;
    readonly once: boolean;
};

export type AddRequest =
    | AddCommandRequest
    | AddButtonRequest
    | AddSelectMenuRequest
    | AddModalRequest
    | AddEventRequest;

export type ParsedCliAction =
    | { readonly action: "help"; readonly text: string }
    | { readonly action: "add"; readonly request: AddRequest };

const handlerKinds = new Set<string>([
    "command",
    "button",
    "select-menu",
    "modal",
    "event",
]);
const commandTypes = new Set<string>(["chat", "user", "message"]);
const selectTypes = new Set<string>([
    "string",
    "user",
    "role",
    "mentionable",
    "channel",
]);
const guardNames = new Set<string>(["ownerOnly", "guildOnly"]);
const schemaLibraries = new Set<string>(["valibot", "zod", "arktype"]);
const optionTypes = new Set<string>([
    "string",
    "integer",
    "number",
    "boolean",
    "user",
    "channel",
    "role",
    "mentionable",
    "attachment",
]);
const autocompleteOptionTypes = new Set<string>([
    "string",
    "integer",
    "number",
]);

/** Matches `packages/core/src/util/declaration.ts:36-37` (lowercase, 1-32 chars). */
export const chatInputNamePattern =
    /^[\p{Ll}\p{Lm}\p{Lo}\p{N}\p{sc=Devanagari}\p{sc=Thai}_-]+$/u;

export const isValidChatInputName = (value: string) =>
    value.length >= 1 && value.length <= 32 && chatInputNamePattern.test(value);

export const rootHelpText = `Usage: hyperion <command> [options]

Commands:
  add <kind> <name> [flags]   Generate a handler file

Kinds:
  command                     Chat-input command, subcommand, or context menu
  button                      Button handler
  select-menu                 Select-menu handler
  modal                       Modal handler
  event                       Discord client event handler

Options:
  -h, --help                  Show help

Run "hyperion add --help" for add options.
`;

export const addHelpText = `Usage: hyperion add <kind> <name> [flags]

Kinds:
  command <name>              Slash command (dot-nested: parent.sub, parent.group.sub) or context menu
  button <customId>           Button handler
  select-menu <customId>      Select-menu handler
  modal <customId>            Modal handler
  event <event> [file]        Client event handler

Global flags:
  --root <dir>                Project root directory (defaults to nearest package.json with @hyperion-js/core)
  --ts                        Generate TypeScript
  --js                        Generate JavaScript (requires "type": "module" in package.json)
  --jsx                       Use .tsx or .jsx extension (adds JSX pragmas to .jsx files)
  --dry-run                   Print planned files and contents without writing
  --force                     Overwrite the main generated file if it already exists
  --description <text>        Command or subcommand description (1-100 characters)
  -h, --help                  Show help

Command flags:
  --type <type>               chat (default), user, or message
  --category <name>           Wrap command in a (category) folder
  --option <spec>             Repeatable: name:type[:required][:autocomplete]
                              Types: string, integer, number, boolean, user, channel, role, mentionable, attachment
  --guard <name>              Repeatable: ownerOnly or guildOnly
  --public                    Set ephemeral: false
  --defer                     Set defer: true

Component flags (button, select-menu, modal):
  --file <name>               Override the generated filename (without extension)
  --params <a,b>              Generate defineParams() with comma-separated keys
  --schema <lib>              Schema library for --params: valibot, zod, or arktype
  --type <type>               Select menu only: string (default), user, role, mentionable, or channel
  --guard <name>              Repeatable: ownerOnly or guildOnly
  --public                    Set ephemeral: false
  --defer                     Set defer: true
  --defer-update              Set defer: "update"

Event flags:
  --once                      Set once: true
`;

const flagOptions = {
    help: { type: "boolean", short: "h" },
    root: { type: "string" },
    ts: { type: "boolean" },
    js: { type: "boolean" },
    jsx: { type: "boolean" },
    "dry-run": { type: "boolean" },
    force: { type: "boolean" },
    description: { type: "string" },
    category: { type: "string" },
    type: { type: "string" },
    option: { type: "string", multiple: true },
    guard: { type: "string", multiple: true },
    public: { type: "boolean" },
    defer: { type: "boolean" },
    "defer-update": { type: "boolean" },
    file: { type: "string" },
    params: { type: "string" },
    schema: { type: "string" },
    once: { type: "boolean" },
} as const;

const parseOptionSpec = (raw: string): ParsedCommandOption => {
    const parts = raw.split(":");

    if (parts.length < 2 || parts.length > 4) {
        throw new CliError(
            `Invalid --option "${raw}". Expected name:type[:required][:autocomplete].`,
        );
    }

    const [name, type, ...modifiers] = parts;

    if (!name || !isValidChatInputName(name)) {
        throw new CliError(
            `Invalid --option name "${name ?? ""}". Option names must be 1-32 lowercase characters matching Discord's command name rules.`,
        );
    }

    if (!type || !optionTypes.has(type)) {
        throw new CliError(
            `Invalid --option type "${type ?? ""}" for "${name}". Expected one of: ${[...optionTypes].join(", ")}.`,
        );
    }

    let required = false;
    let autocomplete = false;

    for (const modifier of modifiers) {
        if (modifier === "required") {
            if (required) {
                throw new CliError(
                    `Duplicate "required" modifier in --option "${raw}".`,
                );
            }

            required = true;
        } else if (modifier === "autocomplete") {
            if (autocomplete) {
                throw new CliError(
                    `Duplicate "autocomplete" modifier in --option "${raw}".`,
                );
            }

            autocomplete = true;
        } else {
            throw new CliError(
                `Invalid modifier "${modifier}" in --option "${raw}". Expected "required" or "autocomplete".`,
            );
        }
    }

    if (autocomplete && !autocompleteOptionTypes.has(type)) {
        throw new CliError(
            `Invalid --option "${raw}": autocomplete is only supported for string, integer, and number options.`,
        );
    }

    return {
        name,
        type: type as CommandOptionTypeName,
        required,
        autocomplete,
    };
};

const parseGuards = (
    rawGuards: readonly string[] | undefined,
): readonly BuiltinGuardName[] => {
    if (!rawGuards || rawGuards.length === 0) return [];

    const result: BuiltinGuardName[] = [];

    for (const guard of rawGuards) {
        if (!guardNames.has(guard)) {
            throw new CliError(
                `Invalid --guard "${guard}". Expected one of: ${[...guardNames].join(", ")}.`,
            );
        }

        const typed = guard as BuiltinGuardName;

        if (!result.includes(typed)) {
            result.push(typed);
        }
    }

    return result;
};

const parseParamsKeys = (raw: string): readonly string[] => {
    const keys = raw.split(",").map(part => part.trim());

    if (keys.length === 0 || keys.some(key => key === "")) {
        throw new CliError(
            `Invalid --params "${raw}". Expected a comma-separated list of non-empty key names.`,
        );
    }

    const seen = new Set<string>();

    for (const key of keys) {
        if (key === "__proto__") {
            throw new CliError(
                'Invalid --params: keys must not include "__proto__".',
            );
        }

        if (seen.has(key)) {
            throw new CliError(
                `Invalid --params "${raw}": duplicate key "${key}".`,
            );
        }

        seen.add(key);
    }

    return keys;
};

const rejectFlag = (present: boolean, flag: string, reason: string) => {
    if (present) {
        throw new CliError(`${flag} ${reason}`);
    }
};

/** Parses CLI arguments into a validated action or help output. */
export const parseCliArgs = (argv: readonly string[]): ParsedCliAction => {
    let parsed: ReturnType<
        typeof parseArgs<{
            options: typeof flagOptions;
            allowPositionals: true;
            strict: true;
        }>
    >;

    try {
        parsed = parseArgs({
            args: [...argv],
            options: flagOptions,
            allowPositionals: true,
            strict: true,
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        throw new CliError(message);
    }

    const { values, positionals } = parsed;
    const subcommand = positionals[0];

    if (values.help) {
        if (subcommand === "add") {
            return { action: "help", text: addHelpText };
        }

        return { action: "help", text: rootHelpText };
    }

    if (!subcommand) {
        throw new CliError(
            'Missing command. Expected "hyperion add <kind> <name>". Run "hyperion --help" for usage.',
        );
    }

    if (subcommand !== "add") {
        throw new CliError(
            `Unknown command "${subcommand}". Expected "add". Run "hyperion --help" for usage.`,
        );
    }

    const kind = positionals[1];

    if (!kind) {
        throw new CliError(
            `Missing handler kind. Expected one of: ${[...handlerKinds].join(", ")}.`,
        );
    }

    if (!handlerKinds.has(kind)) {
        throw new CliError(
            `Unknown handler kind "${kind}". Expected one of: ${[...handlerKinds].join(", ")}.`,
        );
    }

    if (values.ts && values.js) {
        throw new CliError("Cannot pass both --ts and --js.");
    }

    if (values.root !== undefined && !values.root.trim()) {
        throw new CliError("--root must not be empty.");
    }

    const common: CommonAddOptions = {
        ...(values.root !== undefined ? { root: values.root } : {}),
        ...(values.ts
            ? { languageOverride: "ts" as const }
            : values.js
              ? { languageOverride: "js" as const }
              : {}),
        jsx: values.jsx ?? false,
        dryRun: values["dry-run"] ?? false,
        force: values.force ?? false,
    };

    const name = positionals[2];

    if (!name) {
        throw new CliError(
            kind === "event"
                ? "Missing event name. Usage: hyperion add event <event> [file]."
                : `Missing name for "${kind}". Usage: hyperion add ${kind} <name>.`,
        );
    }

    if (kind === "command") {
        if (positionals.length > 3) {
            throw new CliError(
                `Unexpected argument "${positionals[3]}". Usage: hyperion add command <name> [flags].`,
            );
        }

        rejectFlag(
            values["defer-update"] === true,
            "--defer-update",
            "is only supported for button, select-menu, and modal handlers.",
        );
        rejectFlag(
            values.file !== undefined,
            "--file",
            "is not supported for command handlers.",
        );
        rejectFlag(
            values.params !== undefined,
            "--params",
            "is not supported for command handlers.",
        );
        rejectFlag(
            values.schema !== undefined,
            "--schema",
            "is not supported for command handlers.",
        );
        rejectFlag(
            values.once === true,
            "--once",
            "is only supported for event handlers.",
        );

        const rawType = values.type ?? "chat";

        if (!commandTypes.has(rawType)) {
            throw new CliError(
                `Invalid --type "${rawType}" for command. Expected one of: ${[...commandTypes].join(", ")}.`,
            );
        }

        const commandType = rawType as CommandKindType;

        if (commandType !== "chat") {
            rejectFlag(
                values.description !== undefined,
                "--description",
                `is not supported for --type ${commandType} context-menu commands.`,
            );
            rejectFlag(
                (values.option?.length ?? 0) > 0,
                "--option",
                `is not supported for --type ${commandType} context-menu commands.`,
            );
        }

        if (values.description !== undefined) {
            if (
                values.description.length < 1 ||
                values.description.length > 100
            ) {
                throw new CliError(
                    "--description must be between 1 and 100 characters.",
                );
            }
        }

        if (values.category !== undefined) {
            const category = values.category.trim();

            if (!category || /[()[\]{}/\\]/.test(category)) {
                throw new CliError(
                    `Invalid --category "${values.category}". Use a plain name without brackets or path separators.`,
                );
            }
        }

        const rawOptions = values.option ?? [];
        const parsedOptions: ParsedCommandOption[] = [];
        const seenOptionNames = new Set<string>();

        for (const spec of rawOptions) {
            const option = parseOptionSpec(spec);

            if (seenOptionNames.has(option.name)) {
                throw new CliError(`Duplicate --option name "${option.name}".`);
            }

            seenOptionNames.add(option.name);
            parsedOptions.push(option);
        }

        if (parsedOptions.length > 25) {
            throw new CliError(
                "Commands allow at most 25 --option declarations.",
            );
        }

        // Order required options before optional ones, preserving relative order.
        const orderedOptions = [
            ...parsedOptions.filter(option => option.required),
            ...parsedOptions.filter(option => !option.required),
        ];

        return {
            action: "add",
            request: {
                ...common,
                kind: "command",
                name,
                commandType,
                ...(values.description !== undefined
                    ? { description: values.description }
                    : {}),
                ...(values.category !== undefined
                    ? { category: values.category.trim() }
                    : {}),
                options: orderedOptions,
                guards: parseGuards(values.guard),
                isPublic: values.public ?? false,
                defer: values.defer ?? false,
            },
        };
    }

    if (kind === "event") {
        if (positionals.length > 4) {
            throw new CliError(
                `Unexpected argument "${positionals[4]}". Usage: hyperion add event <event> [file] [flags].`,
            );
        }

        rejectFlag(
            values.description !== undefined,
            "--description",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values.category !== undefined,
            "--category",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values.type !== undefined,
            "--type",
            "is not supported for event handlers.",
        );
        rejectFlag(
            (values.option?.length ?? 0) > 0,
            "--option",
            "is not supported for event handlers.",
        );
        rejectFlag(
            (values.guard?.length ?? 0) > 0,
            "--guard",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values.public === true,
            "--public",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values.defer === true,
            "--defer",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values["defer-update"] === true,
            "--defer-update",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values.file !== undefined,
            "--file",
            'is not supported for event handlers; pass the filename as the second positional argument ("hyperion add event <event> [file]").',
        );
        rejectFlag(
            values.params !== undefined,
            "--params",
            "is not supported for event handlers.",
        );
        rejectFlag(
            values.schema !== undefined,
            "--schema",
            "is not supported for event handlers.",
        );

        const file = positionals[3];

        return {
            action: "add",
            request: {
                ...common,
                kind: "event",
                event: name,
                ...(file !== undefined ? { file } : {}),
                once: values.once ?? false,
            },
        };
    }

    // button, select-menu, modal
    if (positionals.length > 3) {
        throw new CliError(
            `Unexpected argument "${positionals[3]}". Usage: hyperion add ${kind} <customId> [flags].`,
        );
    }

    rejectFlag(
        values.description !== undefined,
        "--description",
        `is not supported for ${kind} handlers.`,
    );
    rejectFlag(
        values.category !== undefined,
        "--category",
        `is not supported for ${kind} handlers.`,
    );
    rejectFlag(
        (values.option?.length ?? 0) > 0,
        "--option",
        `is not supported for ${kind} handlers.`,
    );
    rejectFlag(
        values.once === true,
        "--once",
        "is only supported for event handlers.",
    );

    if (kind !== "select-menu") {
        rejectFlag(
            values.type !== undefined,
            "--type",
            `is not supported for ${kind} handlers.`,
        );
    }

    if (values.defer && values["defer-update"]) {
        throw new CliError("Cannot pass both --defer and --defer-update.");
    }

    if (values.schema !== undefined && values.params === undefined) {
        throw new CliError("--schema can only be used with --params.");
    }

    let schema: SchemaLibrary | undefined;

    if (values.schema !== undefined) {
        if (!schemaLibraries.has(values.schema)) {
            throw new CliError(
                `Invalid --schema "${values.schema}". Expected one of: ${[...schemaLibraries].join(", ")}.`,
            );
        }

        schema = values.schema as SchemaLibrary;
    }

    if (values.file !== undefined && !values.file.trim()) {
        throw new CliError("--file must not be empty.");
    }

    const params =
        values.params !== undefined
            ? parseParamsKeys(values.params)
            : undefined;

    const base: ComponentBaseRequest = {
        ...common,
        name,
        ...(values.file !== undefined ? { file: values.file } : {}),
        ...(params !== undefined ? { params } : {}),
        ...(schema !== undefined ? { schema } : {}),
        guards: parseGuards(values.guard),
        isPublic: values.public ?? false,
        defer: values["defer-update"] ? "update" : (values.defer ?? false),
    };

    if (kind === "button") {
        return { action: "add", request: { ...base, kind: "button" } };
    }

    if (kind === "modal") {
        return { action: "add", request: { ...base, kind: "modal" } };
    }

    const rawSelectType = values.type ?? "string";

    if (!selectTypes.has(rawSelectType)) {
        throw new CliError(
            `Invalid --type "${rawSelectType}" for select-menu. Expected one of: ${[...selectTypes].join(", ")}.`,
        );
    }

    return {
        action: "add",
        request: {
            ...base,
            kind: "select-menu",
            selectType: rawSelectType as SelectMenuKindType,
        },
    };
};
