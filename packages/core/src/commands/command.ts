import {
    ApplicationCommandOptionType,
    ApplicationCommandType,
    type ChatInputCommandInteraction,
    type MessageApplicationCommandData,
    type MessageContextMenuCommandInteraction,
    type UserApplicationCommandData,
    type UserContextMenuCommandInteraction,
} from "discord.js";
import type {
    AnyInputDefinition,
    HandlerInput,
    HandlerResult,
    InferredInput,
    NoResolve,
} from "../components/handler-spec.ts";
import type {
    AutocompleteContext,
    InteractionContext,
} from "../contexts/index.ts";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import { assertPlainDeclaration } from "../util/declaration.ts";
import {
    type CommandDefer,
    validateResponseOptions,
} from "../util/handler-response.ts";
import type {
    CommandInputResult,
    CommandInputSchema,
} from "./command-input.ts";
import type {
    ChatInputCommandData,
    ChatInputOptionData,
    CommandDeclaration,
    CommandOptionsMap,
    DeclarationCommandType,
    DeclarationOptions,
} from "./command-options.ts";
import { validateCommandInput } from "./validate-command-input.ts";

export type CommandType =
    | ApplicationCommandType.ChatInput
    | ApplicationCommandType.User
    | ApplicationCommandType.Message;

type CommandDataByType = {
    [ApplicationCommandType.ChatInput]: ChatInputCommandData;
    [ApplicationCommandType.User]: UserApplicationCommandData;
    [ApplicationCommandType.Message]: MessageApplicationCommandData;
};

type CommandInteractions = {
    [ApplicationCommandType.ChatInput]: ChatInputCommandInteraction;
    [ApplicationCommandType.User]: UserContextMenuCommandInteraction;
    [ApplicationCommandType.Message]: MessageContextMenuCommandInteraction;
};

type CommandDefinition = CommandType | AnyInputDefinition;

type DefinitionCommandType<Definition> = Definition extends CommandType
    ? Definition
    : ApplicationCommandType.ChatInput;

type OptionsContext<Options> = Options extends readonly ChatInputOptionData[]
    ? { readonly options: CommandOptionsMap<Options> }
    : unknown;

/** The context guards and input resolvers see: options (when declared), never input. */
type CommandBaseContext<
    Type extends CommandType,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = InteractionContext<CommandInteractions[Type]> & OptionsContext<Options>;

/** The context for a definition the caller built, so it's already valid. */
type CommandContextOf<
    Definition,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = CommandBaseContext<DefinitionCommandType<Definition>, Options> &
    (Definition extends AnyInputDefinition
        ? { readonly input: CommandInputResult<Definition> }
        : unknown);

export type CommandContext<
    Definition extends CommandDefinition = ApplicationCommandType.ChatInput,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = CommandContextOf<Definition, Options>;

export type { AutocompleteContext };

export type CommandOptions<
    Definition = ApplicationCommandType.ChatInput,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = {
    command: CommandDataByType[DefinitionCommandType<Definition>];
    /** Defer the initial response after guards and before input and `run()`. */
    defer?: CommandDefer;
    /** Default visibility for responses and reply deferrals; defaults to `true`. */
    ephemeral?: boolean;
    guards?: readonly GuardProvider<
        CommandBaseContext<DefinitionCommandType<Definition>, Options>
    >[];
} & (Definition extends AnyInputDefinition
    ? { input: Definition }
    : { input?: never });

type CommandRun<
    Definition,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = (ctx: CommandContextOf<Definition, Options>) => HandlerResult;

type AutocompleteRun<
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = (ctx: AutocompleteContext<Options>) => HandlerResult;

export class Command<
    Definition = ApplicationCommandType.ChatInput,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> {
    readonly command: CommandDataByType[DefinitionCommandType<Definition>];
    readonly commandType: DefinitionCommandType<Definition>;
    readonly defer: CommandDefer;
    readonly ephemeral: boolean;
    readonly guards: readonly GuardProvider<
        InteractionContext<
            CommandInteractions[DefinitionCommandType<Definition>]
        >
    >[];
    readonly input: AnyInputDefinition | undefined;
    // Stored loosely so handlers of different specs stay assignable to each
    // other; run() restores the type.
    readonly #run: (ctx: never) => HandlerResult;
    readonly #autocomplete: ((ctx: never) => HandlerResult) | undefined;

    constructor(
        options: CommandOptions<Definition, Options> & {
            run: CommandRun<Definition, Options>;
            autocomplete?: AutocompleteRun<Options>;
        },
    ) {
        assertPlainDeclaration(options.command, "Command data");

        const raw = options.command as Record<string, unknown>;
        const type = (raw.type ?? ApplicationCommandType.ChatInput) as number;

        if (
            type !== ApplicationCommandType.ChatInput &&
            type !== ApplicationCommandType.User &&
            type !== ApplicationCommandType.Message
        ) {
            throw new TypeError(
                "Command data must define a chat-input, user, or message command.",
            );
        }

        if (
            type === ApplicationCommandType.ChatInput &&
            Array.isArray(raw.options) &&
            raw.options.some(
                option =>
                    option &&
                    typeof option === "object" &&
                    ((option as { type?: number }).type ===
                        ApplicationCommandOptionType.Subcommand ||
                        (option as { type?: number }).type ===
                            ApplicationCommandOptionType.SubcommandGroup),
            )
        ) {
            throw new TypeError(
                "Standalone commands cannot define subcommands or subcommand groups. Use a parent folder and defineParentCommand().",
            );
        }

        this.command = options.command;
        this.commandType = type as DefinitionCommandType<Definition>;

        const response = validateResponseOptions<CommandDefer>(
            "Commands",
            options,
        );
        this.defer = response.defer;
        this.ephemeral = response.ephemeral;

        this.input = validateCommandInput(
            options.input,
            type === ApplicationCommandType.ChatInput,
        );

        this.guards = freezeGuards(
            "Command",
            options.guards as
                | readonly GuardProvider<
                      InteractionContext<
                          CommandInteractions[DefinitionCommandType<Definition>]
                      >
                  >[]
                | undefined,
        );

        this.#run = options.run as (ctx: never) => HandlerResult;

        if (options.autocomplete !== undefined) {
            this.#autocomplete = options.autocomplete as (
                ctx: never,
            ) => HandlerResult;
            this.autocomplete = (ctx: AutocompleteContext<Options>) =>
                this.#autocomplete?.(ctx as never);
        }
    }

    run(ctx: CommandContextOf<Definition, Options>): HandlerResult {
        return this.#run(ctx as never);
    }

    autocomplete?(ctx: AutocompleteContext<Options>): HandlerResult;
}

type DefinedCommand<
    Data,
    Schema extends CommandInputSchema | undefined,
    Result,
> = Schema extends CommandInputSchema
    ? InferredInput<
          Schema,
          Result,
          CommandBaseContext<
              ApplicationCommandType.ChatInput,
              DeclarationOptions<Data>
          >
      >
    : DeclarationCommandType<Data>;

/**
 * Defines a top-level command. The declaration decides the command type, typed
 * options, autocomplete focus, and input context types.
 */
export const defineCommand = <
    const Data extends CommandDeclaration,
    Schema extends CommandInputSchema | undefined = undefined,
    Result = NoResolve,
>(
    options: {
        command: Data;
        defer?: CommandDefer;
        ephemeral?: boolean;
        input?: HandlerInput<
            Schema,
            Result,
            CommandBaseContext<
                ApplicationCommandType.ChatInput,
                DeclarationOptions<Data>
            >
        >;
        guards?: readonly GuardProvider<
            CommandBaseContext<
                DeclarationCommandType<Data>,
                DeclarationOptions<Data>
            >
        >[];
        run: CommandRun<
            DefinedCommand<Data, Schema, Result>,
            DeclarationOptions<Data>
        >;
        autocomplete?: AutocompleteRun<DeclarationOptions<Data>>;
    } & (DeclarationCommandType<Data> extends ApplicationCommandType.ChatInput
        ? unknown
        : { input?: never; autocomplete?: never }),
): Command<DefinedCommand<Data, Schema, Result>, DeclarationOptions<Data>> => {
    if (typeof options?.run !== "function") {
        throw new TypeError("Commands must provide a run() function.");
    }

    if (
        options.autocomplete !== undefined &&
        typeof options.autocomplete !== "function"
    ) {
        throw new TypeError("Command autocomplete() must be a function.");
    }

    // The options match the inferred definition; TypeScript can't relate the
    // two forms while the type parameters are still generic.
    const command = new Command<
        DefinedCommand<Data, Schema, Result>,
        DeclarationOptions<Data>
    >(options as never);

    Object.freeze(command);

    return command;
};

export type AnyCommand =
    | Command<ApplicationCommandType.ChatInput>
    | Command<ApplicationCommandType.User>
    | Command<ApplicationCommandType.Message>;
