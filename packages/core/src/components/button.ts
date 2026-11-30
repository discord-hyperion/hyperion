import type { CustomIdButtonBuilder } from "@discordjs/builders";
import type { ButtonInteraction } from "discord.js";
import type { InteractionContext } from "../contexts/index.ts";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import {
    type HandlerDefer,
    validateResponseOptions,
} from "../util/handler-response.ts";
import { type ParamsDefinition, validateParams } from "./custom-id-params.ts";
import { handlerCustomId } from "./handler-options.ts";
import type {
    EmptySpec,
    HandlerResult,
    KnownKeys,
    ParamsContext,
    RouteOptions,
    SpecParams,
} from "./handler-spec.ts";

/** The keys a button context's type argument may set. */
export type ButtonSpec = { params?: ParamsDefinition };

/** A button type argument with only known keys. */
export type ValidButtonSpec<Spec> = ButtonSpec & KnownKeys<Spec, ButtonSpec>;

/** The context for a spec the caller built, so its keys are already known. */
type ButtonContextOf<Spec> = InteractionContext<ButtonInteraction> &
    ParamsContext<SpecParams<Spec>>;

export type ButtonContext<Spec extends ValidButtonSpec<Spec> = EmptySpec> =
    ButtonContextOf<Spec>;

type ButtonRun<Spec> = (ctx: ButtonContextOf<Spec>) => HandlerResult;

export type ButtonHandlerOptions<Spec extends ButtonSpec = EmptySpec> = {
    /** Defer a reply (`true`) or source-message update (`"update"`) after guards. */
    defer?: HandlerDefer;
    /** Default visibility for responses and reply deferrals; defaults to `true`. */
    ephemeral?: boolean;
    guards?: readonly GuardProvider<ButtonContextOf<Spec>>[];
} & RouteOptions<SpecParams<Spec>, CustomIdButtonBuilder>;

export class ButtonHandler<Spec extends ButtonSpec = EmptySpec> {
    readonly builder: CustomIdButtonBuilder | undefined;
    readonly params: ParamsDefinition | undefined;
    /** The exact custom ID, or the route for a params handler. */
    readonly customId: string;
    readonly defer: HandlerDefer;
    readonly ephemeral: boolean;
    readonly guards: readonly GuardProvider<ButtonContextOf<Spec>>[];
    // Stored loosely so handlers of different specs stay assignable to each
    // other; run() restores the type.
    readonly #run: (ctx: never) => HandlerResult;

    constructor(
        options: ButtonHandlerOptions<Spec> & { run: ButtonRun<Spec> },
    ) {
        this.params = validateParams(options.params);
        this.customId = handlerCustomId(
            "Button",
            options.customId,
            this.params,
            options.builder,
        );
        this.builder = options.builder;

        const response = validateResponseOptions<HandlerDefer>(
            "Button handlers",
            options,
            { update: true },
        );
        this.defer = response.defer;
        this.ephemeral = response.ephemeral;

        this.guards = freezeGuards("Button", options.guards);

        this.#run = options.run;
    }

    run(ctx: ButtonContextOf<Spec>): HandlerResult {
        return this.#run(ctx as never);
    }
}

type ParamsSpec<Params> = Params extends ParamsDefinition
    ? { params: Params }
    : EmptySpec;

/** Defines a button handler. Its params and context types are inferred. */
export const defineButton = <
    Params extends ParamsDefinition | undefined = undefined,
>(
    options: {
        params?: Params;
        defer?: HandlerDefer;
        ephemeral?: boolean;
        guards?: readonly GuardProvider<ButtonContextOf<ParamsSpec<Params>>>[];
        run: ButtonRun<ParamsSpec<Params>>;
    } & RouteOptions<NoInfer<Params>, CustomIdButtonBuilder>,
): ButtonHandler<ParamsSpec<Params>> => {
    if (typeof options?.run !== "function") {
        throw new TypeError("Button handlers must provide a run() function.");
    }

    // The options match the inferred spec; TypeScript can't relate the two
    // forms of the route options while Params is still generic.
    const handler = new ButtonHandler<ParamsSpec<Params>>(options as never);

    Object.freeze(handler);

    return handler;
};
