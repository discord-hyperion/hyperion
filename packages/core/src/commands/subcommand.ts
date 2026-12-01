import {
    ApplicationCommandOptionType,
    type ApplicationCommandSubCommandData,
    type ApplicationCommandType,
} from "discord.js";
import type {
    AnyInputDefinition,
    HandlerInput,
    HandlerResult,
    InferredInput,
    NoResolve,
} from "../components/handler-spec.ts";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import { assertPlainDeclaration } from "../util/declaration.ts";
import {
    type CommandDefer,
    validateResponseOptions,
} from "../util/handler-response.ts";
import type { AutocompleteContext, CommandContext } from "./command.ts";
import type { CommandInputSchema } from "./command-input.ts";
import type {
    ChatInputOptionData,
    DeclarationOptions,
} from "./command-options.ts";
import { validateCommandInput } from "./validate-command-input.ts";

/** Subcommand data accepted by `defineSubcommand()`, with `type` supplied automatically. */
export type SubcommandData = Omit<ApplicationCommandSubCommandData, "type"> & {
    type?: never;
};

type SubcommandBaseContext<
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = CommandContext<ApplicationCommandType.ChatInput, Options>;

type SubcommandContext<
    Input,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = CommandContext<
    Input extends AnyInputDefinition ? Input : ApplicationCommandType.ChatInput,
    Options
>;

export type SubcommandOptions<
    Input extends AnyInputDefinition | undefined = undefined,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> = {
    command: SubcommandData;
    /** Defer the initial response after guards and before input and `run()`. */
    defer?: CommandDefer;
    /** Default visibility for responses and reply deferrals; defaults to `true`. */
    ephemeral?: boolean;
    guards?: readonly GuardProvider<SubcommandBaseContext<Options>>[];
} & (Input extends AnyInputDefinition ? { input: Input } : { input?: never });

/** A bare `Subcommand` is any subcommand, with or without input or options. */
export class Subcommand<
    Input extends AnyInputDefinition | undefined =
        | AnyInputDefinition
        | undefined,
    Options extends readonly ChatInputOptionData[] | undefined = undefined,
> {
    readonly command: SubcommandData;
    readonly defer: CommandDefer;
    readonly ephemeral: boolean;
    readonly guards: readonly GuardProvider<CommandContext>[];
    readonly input: AnyInputDefinition | undefined;
    // Stored loosely so subcommands with different input stay assignable to each
    // other; run() restores the type.
    readonly #run: (ctx: never) => HandlerResult;
    readonly #autocomplete: ((ctx: never) => HandlerResult) | undefined;

    constructor(
        options: SubcommandOptions<Input, Options> & {
            run: (ctx: SubcommandContext<Input, Options>) => HandlerResult;
            autocomplete?: (ctx: AutocompleteContext<Options>) => HandlerResult;
        },
    ) {
        assertPlainDeclaration(options.command, "Subcommand data");

        const raw = options.command as Record<string, unknown>;

        if (raw.type !== undefined) {
            throw new TypeError(
                "Subcommand data omits type; Hyperion sets ApplicationCommandOptionType.Subcommand.",
            );
        }

        if (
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
                "Subcommands cannot contain nested subcommands or subcommand groups.",
            );
        }

        this.command = options.command;

        const response = validateResponseOptions<CommandDefer>(
            "Subcommands",
            options,
        );
        this.defer = response.defer;
        this.ephemeral = response.ephemeral;

        this.input = validateCommandInput(options.input);
        this.guards = freezeGuards(
            "Command",
            options.guards as
                | readonly GuardProvider<CommandContext>[]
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

    run(ctx: SubcommandContext<Input, Options>): HandlerResult {
        return this.#run(ctx as never);
    }

    autocomplete?(ctx: AutocompleteContext<Options>): HandlerResult;
}

/** Defines a subcommand. Its typed options, autocomplete focus, and input types are inferred. */
export const defineSubcommand = <
    const Data extends SubcommandData,
    Schema extends CommandInputSchema | undefined = undefined,
    Result = NoResolve,
>(options: {
    command: Data;
    defer?: CommandDefer;
    ephemeral?: boolean;
    input?: HandlerInput<
        Schema,
        Result,
        SubcommandBaseContext<DeclarationOptions<Data>>
    >;
    guards?: readonly GuardProvider<
        SubcommandBaseContext<DeclarationOptions<Data>>
    >[];
    run: (
        ctx: SubcommandContext<
            InferredInput<
                Schema,
                Result,
                SubcommandBaseContext<DeclarationOptions<Data>>
            >,
            DeclarationOptions<Data>
        >,
    ) => HandlerResult;
    autocomplete?: (
        ctx: AutocompleteContext<DeclarationOptions<Data>>,
    ) => HandlerResult;
}): Subcommand<
    InferredInput<
        Schema,
        Result,
        SubcommandBaseContext<DeclarationOptions<Data>>
    >,
    DeclarationOptions<Data>
> => {
    if (typeof options?.run !== "function") {
        throw new TypeError("Subcommands must provide a run() function.");
    }

    if (
        options.autocomplete !== undefined &&
        typeof options.autocomplete !== "function"
    ) {
        throw new TypeError("Subcommand autocomplete() must be a function.");
    }

    // The options match the inferred input; TypeScript can't relate the two
    // forms while the type parameters are still generic.
    const subcommand = new Subcommand<
        InferredInput<
            Schema,
            Result,
            SubcommandBaseContext<DeclarationOptions<Data>>
        >,
        DeclarationOptions<Data>
    >(options as never);

    Object.freeze(subcommand);

    return subcommand;
};
