import { ChatInputCommandSubcommandBuilder } from "@discordjs/builders";
import type { ApplicationCommandType } from "discord.js";
import type {
    HandlerInput,
    HandlerResult,
    InferredInput,
    NoResolve,
} from "../components/handler-spec.ts";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import {
    type CommandDefer,
    validateResponseOptions,
} from "../util/handler-response.ts";
import type { AutocompleteContext, CommandContext } from "./command.ts";
import type {
    CommandInputDefinition,
    CommandInputSchema,
} from "./command-input.ts";
import { validateCommandInput } from "./validate-command-input.ts";

export type SubcommandOptions<
    Input extends CommandInputDefinition | undefined = undefined,
> = {
    builder: ChatInputCommandSubcommandBuilder;
    /** Defer the initial response after guards and before input and `run()`. */
    defer?: CommandDefer;
    /** Default visibility for responses and reply deferrals; defaults to `true`. */
    ephemeral?: boolean;
    guards?: readonly GuardProvider<CommandContext>[];
} & (Input extends CommandInputDefinition
    ? { input: Input }
    : { input?: never });

type SubcommandContext<Input> = CommandContext<
    Input extends CommandInputDefinition
        ? Input
        : ApplicationCommandType.ChatInput
>;

/** A bare `Subcommand` is any subcommand, with or without input. */
export class Subcommand<
    Input extends CommandInputDefinition | undefined =
        | CommandInputDefinition
        | undefined,
> {
    readonly builder: ChatInputCommandSubcommandBuilder;
    readonly defer: CommandDefer;
    readonly ephemeral: boolean;
    readonly guards: readonly GuardProvider<CommandContext>[];
    readonly input: CommandInputDefinition | undefined;
    // Stored loosely so subcommands with different input stay assignable to each
    // other; run() restores the type.
    readonly #run: (ctx: never) => HandlerResult;

    constructor(
        options: SubcommandOptions<Input> & {
            run: (ctx: SubcommandContext<Input>) => HandlerResult;
            autocomplete?: (ctx: AutocompleteContext) => HandlerResult;
        },
    ) {
        if (!(options.builder instanceof ChatInputCommandSubcommandBuilder)) {
            throw new TypeError(
                "Subcommands require a ChatInputCommandSubcommandBuilder.",
            );
        }

        this.builder = options.builder;

        const response = validateResponseOptions<CommandDefer>(
            "Subcommands",
            options,
        );
        this.defer = response.defer;
        this.ephemeral = response.ephemeral;

        this.input = validateCommandInput(options.input);
        this.guards = freezeGuards("Command", options.guards);
        this.#run = options.run;

        if (options.autocomplete !== undefined) {
            this.autocomplete = options.autocomplete;
        }
    }

    run(ctx: SubcommandContext<Input>): HandlerResult {
        return this.#run(ctx as never);
    }

    autocomplete?(ctx: AutocompleteContext): HandlerResult;
}

/** Defines a subcommand. Its input and context types are inferred. */
export const defineSubcommand = <
    Schema extends CommandInputSchema | undefined = undefined,
    Result = NoResolve,
>(options: {
    builder: ChatInputCommandSubcommandBuilder;
    defer?: CommandDefer;
    ephemeral?: boolean;
    input?: HandlerInput<Schema, Result, CommandContext>;
    guards?: readonly GuardProvider<CommandContext>[];
    run: (
        ctx: SubcommandContext<InferredInput<Schema, Result, CommandContext>>,
    ) => HandlerResult;
    autocomplete?: (ctx: AutocompleteContext) => HandlerResult;
}): Subcommand<InferredInput<Schema, Result, CommandContext>> => {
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
        InferredInput<Schema, Result, CommandContext>
    >(options as never);

    Object.freeze(subcommand);

    return subcommand;
};
