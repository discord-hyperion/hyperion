import type {
    APIModalInteractionResponseCallbackData,
    Attachment,
    ComponentType,
    ModalComponentData,
    ModalSubmitInteraction,
} from "discord.js";
import type {
    CommandInputDefinition,
    CommandInputOptions,
    CommandInputResolver,
    CommandInputSchema,
} from "../commands/command-input.ts";
import type { InteractionContext } from "../contexts/index.ts";
import { freezeGuards } from "../guards/guard.ts";
import type { GuardProvider } from "../guards/index.ts";
import {
    type HandlerDefer,
    validateResponseOptions,
} from "../util/handler-response.ts";
import { validateInput } from "../util/validate-input.ts";
import { type ParamsDefinition, validateParams } from "./custom-id-params.ts";
import { handlerCustomId, type Template } from "./handler-options.ts";
import type {
    AnyInputDefinition,
    EmptySpec,
    HandlerInput,
    HandlerResult,
    InferredInput,
    InferredSpec,
    InputContext,
    InputOptions,
    KnownKeys,
    NoResolve,
    ParamsContext,
    RouteOptions,
    SpecInput,
    SpecParams,
} from "./handler-spec.ts";

/** Literal modal template: camelCase discord.js data or raw Discord API data. */
export type ModalTemplate =
    | (ModalComponentData & { custom_id?: never })
    | (APIModalInteractionResponseCallbackData & { customId?: never });

/** Params modal template: omits `customId` because the params route supplies it. */
export type ParamsModalTemplate =
    | (Omit<ModalComponentData, "customId"> & {
          customId?: never;
          custom_id?: never;
      })
    | (Omit<APIModalInteractionResponseCallbackData, "custom_id"> & {
          custom_id?: string;
          customId?: never;
      });

type AnyModalTemplate = ModalTemplate | ParamsModalTemplate;

type OptionValues<Options> = Options extends readonly (infer Opt extends {
    readonly value: string;
})[]
    ? [Opt] extends [never]
        ? string
        : string extends Opt["value"]
          ? string
          : Opt["value"]
    : string;

type ModalControlValue<Control> = Control extends {
    readonly type: ComponentType.TextInput;
}
    ? string
    : Control extends { readonly type: ComponentType.StringSelect }
      ? Control extends { readonly options: infer Options }
          ? readonly OptionValues<Options>[]
          : readonly string[]
      : Control extends {
              readonly type:
                  | ComponentType.UserSelect
                  | ComponentType.RoleSelect
                  | ComponentType.MentionableSelect
                  | ComponentType.ChannelSelect;
          }
        ? readonly string[]
        : Control extends { readonly type: ComponentType.FileUpload }
          ? readonly Attachment[]
          : Control extends { readonly type: ComponentType.RadioGroup }
            ? Control extends { readonly options: infer Options }
                ? Control extends { readonly required: false }
                    ? OptionValues<Options> | null
                    : OptionValues<Options>
                : Control extends { readonly required: false }
                  ? string | null
                  : string
            : Control extends { readonly type: ComponentType.CheckboxGroup }
              ? Control extends { readonly options: infer Options }
                  ? readonly OptionValues<Options>[]
                  : readonly string[]
              : Control extends { readonly type: ComponentType.Checkbox }
                ? boolean
                : never;

type ExtractCamelCaseControls<Components> =
    Components extends readonly (infer Entry)[]
        ? Entry extends {
              readonly component: infer Control extends {
                  readonly customId: string;
              };
          }
            ? "custom_id" extends keyof Control
                ? never
                : string extends Control["customId"]
                  ? never
                  : Control
            : never
        : never;

/** Typed `ctx.values` map inferred from a camelCase modal template, or `undefined`. */
export type ModalTemplateValues<TemplateData> =
    "custom_id" extends keyof TemplateData
        ? undefined
        : TemplateData extends { readonly components: infer Components }
          ? [ExtractCamelCaseControls<Components>] extends [never]
              ? undefined
              : {
                    readonly [Control in ExtractCamelCaseControls<Components> as Control["customId"]]: ModalControlValue<Control>;
                }
          : undefined;

const hasCamelCaseControls = (template: Template) => {
    const record = template as Record<string, unknown>;

    if ("custom_id" in record) return false;
    if (!Array.isArray(record.components)) return false;

    return record.components.some(entry => {
        if (!entry || typeof entry !== "object") return false;

        const component = (entry as Record<string, unknown>).component;

        return (
            Boolean(component) &&
            typeof component === "object" &&
            "customId" in (component as object) &&
            !("custom_id" in (component as object)) &&
            typeof (component as Record<string, unknown>).customId === "string"
        );
    });
};

type ValuesContext<Values> =
    Values extends Readonly<Record<string, unknown>>
        ? { readonly values: Values }
        : unknown;

/** The submission context guards and input resolvers see: params and typed values, never input. */
type ModalBaseContext<
    Params extends ParamsDefinition | undefined = undefined,
    Values extends Readonly<Record<string, unknown>> | undefined = undefined,
> = InteractionContext<ModalSubmitInteraction> &
    ParamsContext<Params> &
    ValuesContext<Values>;

export type ModalInputDefinition<
    Params extends ParamsDefinition | undefined = undefined,
    Values extends Readonly<Record<string, unknown>> | undefined = undefined,
> = CommandInputDefinition<ModalBaseContext<Params, Values>>;
export type ModalInputOptions<
    Schema extends CommandInputSchema = CommandInputSchema,
    Result = unknown,
> = CommandInputOptions<
    Schema,
    Result,
    InteractionContext<ModalSubmitInteraction>
>;
export type ModalInputResolver<
    Value = unknown,
    Result = unknown,
> = CommandInputResolver<
    Value,
    Result,
    InteractionContext<ModalSubmitInteraction>
>;

/** The keys a modal handler's type argument may set. */
export type ModalSpec = {
    params?: ParamsDefinition;
    input?: AnyInputDefinition;
    values?: Readonly<Record<string, unknown>>;
};

type SpecValues<Spec> = Spec extends {
    values: infer Values extends Readonly<Record<string, unknown>>;
}
    ? Values
    : undefined;

/** A modal type argument: known keys, and input whose resolver accepts the context. */
export type ValidModalSpec<Spec> = ModalSpec &
    KnownKeys<Spec, ModalSpec> & {
        input?: ModalInputDefinition<SpecParams<Spec>, SpecValues<Spec>>;
    };

/** The context for a spec the caller built, so its keys are already known. */
type ModalContextOf<Spec> = ModalBaseContext<
    SpecParams<Spec>,
    SpecValues<Spec>
> &
    InputContext<SpecInput<Spec>>;

export type ModalContext<Spec extends ValidModalSpec<Spec> = EmptySpec> =
    ModalContextOf<Spec>;

type ModalRun<Spec> = (ctx: ModalContextOf<Spec>) => HandlerResult;

export type ModalHandlerOptions<Spec extends ModalSpec = EmptySpec> = {
    /** Defer a reply (`true`) or source-message update (`"update"`) after guards. */
    defer?: HandlerDefer;
    /** Default visibility for responses and reply deferrals; defaults to `true`. */
    ephemeral?: boolean;
    /** Guards run before input, so they see params and typed values, never `ctx.input`. */
    guards?: readonly GuardProvider<
        ModalBaseContext<SpecParams<Spec>, SpecValues<Spec>>
    >[];
} & InputOptions<
    SpecInput<Spec>,
    ModalInputDefinition<SpecParams<Spec>, SpecValues<Spec>>
> &
    /*
     * A form template (`template`) is recommended, since `ctx.values` and `input`
     * read its modal-control custom IDs; callers get copies through `client.modals.build()`.
     */
    RouteOptions<SpecParams<Spec>, ModalTemplate, ParamsModalTemplate>;

export class ModalHandler<Spec extends ModalSpec = EmptySpec> {
    readonly template: AnyModalTemplate | undefined;
    readonly hasTypedValues: boolean;
    readonly params: ParamsDefinition | undefined;
    /** The exact custom ID, or the route for a params handler. */
    readonly customId: string;
    readonly defer: HandlerDefer;
    readonly ephemeral: boolean;
    readonly guards: readonly GuardProvider<
        InteractionContext<ModalSubmitInteraction>
    >[];

    readonly input: ModalInputDefinition | undefined;
    // Stored loosely so handlers of different specs stay assignable to each
    // other; run() restores the type.
    readonly #run: (ctx: never) => HandlerResult;

    constructor(options: ModalHandlerOptions<Spec> & { run: ModalRun<Spec> }) {
        const template = options.template as Template | undefined;

        this.params = validateParams(options.params);
        this.customId = handlerCustomId(
            "Modal",
            options.customId,
            this.params,
            template,
        );
        this.template = options.template;
        this.hasTypedValues =
            template !== undefined && hasCamelCaseControls(template);

        const response = validateResponseOptions<HandlerDefer>(
            "Modal handlers",
            options,
            { update: true },
        );
        this.defer = response.defer;
        this.ephemeral = response.ephemeral;

        this.input = validateInput(
            options.input as ModalInputDefinition | undefined,
        );
        this.guards = freezeGuards(
            "Modal",
            options.guards as
                | readonly GuardProvider<
                      InteractionContext<ModalSubmitInteraction>
                  >[]
                | undefined,
        );

        this.#run = options.run;
    }

    run(ctx: ModalContextOf<Spec>): HandlerResult {
        return this.#run(ctx as never);
    }
}

type DefinedModalSpec<
    TemplateData,
    Params,
    Schema extends CommandInputSchema | undefined,
    Result,
> = InferredSpec<{
    params: Params;
    values: ModalTemplateValues<TemplateData>;
    input: InferredInput<
        Schema,
        Result,
        ModalBaseContext<
            Params & (ParamsDefinition | undefined),
            ModalTemplateValues<TemplateData>
        >
    >;
}>;

/**
 * Defines a modal handler. Its params, typed control values (from a camelCase
 * template), input, and context types are inferred.
 */
export const defineModal = <
    const TemplateData extends AnyModalTemplate | undefined = undefined,
    Params extends ParamsDefinition | undefined = undefined,
    Schema extends CommandInputSchema | undefined = undefined,
    Result = NoResolve,
>(
    options: {
        params?: Params;
        defer?: HandlerDefer;
        ephemeral?: boolean;
        input?: HandlerInput<
            Schema,
            Result,
            ModalBaseContext<Params, ModalTemplateValues<TemplateData>>
        >;
        guards?: readonly GuardProvider<
            ModalBaseContext<Params, ModalTemplateValues<TemplateData>>
        >[];
        run: ModalRun<DefinedModalSpec<TemplateData, Params, Schema, Result>>;
    } & RouteOptions<
        NoInfer<Params>,
        TemplateData & ModalTemplate,
        TemplateData & ParamsModalTemplate
    >,
): ModalHandler<DefinedModalSpec<TemplateData, Params, Schema, Result>> => {
    if (typeof options?.run !== "function") {
        throw new TypeError("Modal handlers must provide a run() function.");
    }

    // The options match the inferred spec; TypeScript can't relate the two
    // forms while the type parameters are still generic.
    const handler = new ModalHandler<
        DefinedModalSpec<TemplateData, Params, Schema, Result>
    >(options as never);

    Object.freeze(handler);

    return handler;
};
