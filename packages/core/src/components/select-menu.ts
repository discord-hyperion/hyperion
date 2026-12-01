import {
    type APIChannelSelectComponent,
    type APIMentionableSelectComponent,
    type APIRoleSelectComponent,
    type APIStringSelectComponent,
    type APIUserSelectComponent,
    type ChannelSelectMenuComponentData,
    ComponentType,
    type MappedInteractionTypes,
    type MentionableSelectMenuComponentData,
    type RoleSelectMenuComponentData,
    type StringSelectMenuComponentData,
    type UserSelectMenuComponentData,
} from "discord.js";
import type {
    CommandInputDefinition,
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
    SpecInput,
    SpecParams,
} from "./handler-spec.ts";

export type SelectMenuType =
    | ComponentType.StringSelect
    | ComponentType.UserSelect
    | ComponentType.RoleSelect
    | ComponentType.MentionableSelect
    | ComponentType.ChannelSelect;

const selectMenuTypes: readonly unknown[] = [
    ComponentType.StringSelect,
    ComponentType.UserSelect,
    ComponentType.RoleSelect,
    ComponentType.MentionableSelect,
    ComponentType.ChannelSelect,
];

type CamelCaseSelectDataByType = {
    [ComponentType.StringSelect]: StringSelectMenuComponentData & {
        custom_id?: never;
        min_values?: never;
        max_values?: never;
    };
    [ComponentType.UserSelect]: UserSelectMenuComponentData & {
        custom_id?: never;
        default_values?: never;
        min_values?: never;
        max_values?: never;
    };
    [ComponentType.RoleSelect]: RoleSelectMenuComponentData & {
        custom_id?: never;
        default_values?: never;
        min_values?: never;
        max_values?: never;
    };
    [ComponentType.MentionableSelect]: MentionableSelectMenuComponentData & {
        custom_id?: never;
        default_values?: never;
        min_values?: never;
        max_values?: never;
    };
    [ComponentType.ChannelSelect]: ChannelSelectMenuComponentData & {
        custom_id?: never;
        channel_types?: never;
        default_values?: never;
        min_values?: never;
        max_values?: never;
    };
};

type RawApiSelectDataByType = {
    [ComponentType.StringSelect]: APIStringSelectComponent & {
        customId?: never;
    };
    [ComponentType.UserSelect]: APIUserSelectComponent & { customId?: never };
    [ComponentType.RoleSelect]: APIRoleSelectComponent & { customId?: never };
    [ComponentType.MentionableSelect]: APIMentionableSelectComponent & {
        customId?: never;
    };
    [ComponentType.ChannelSelect]: APIChannelSelectComponent & {
        customId?: never;
    };
};

/** Literal select-menu template for one kind: camelCase discord.js data or raw Discord API data. */
export type SelectMenuTemplate<Type extends SelectMenuType = SelectMenuType> =
    Type extends SelectMenuType
        ? CamelCaseSelectDataByType[Type] | RawApiSelectDataByType[Type]
        : never;

/** Params select-menu template for one kind: omits `customId` because the params route supplies it. */
export type ParamsSelectMenuTemplate<
    Type extends SelectMenuType = SelectMenuType,
> = Type extends SelectMenuType
    ?
          | (Omit<CamelCaseSelectDataByType[Type], "customId"> & {
                customId?: never;
                custom_id?: never;
            })
          | (Omit<RawApiSelectDataByType[Type], "custom_id"> & {
                custom_id?: string;
                customId?: never;
            })
    : never;

type AnySelectMenuTemplate = SelectMenuTemplate | ParamsSelectMenuTemplate;

type IsRawApiSelectTemplate<TemplateData> =
    "custom_id" extends keyof TemplateData
        ? true
        : "min_values" extends keyof TemplateData
          ? true
          : "max_values" extends keyof TemplateData
            ? true
            : false;

/** Typed `ctx.values` inferred from a camelCase string-select template, or `undefined`. */
export type SelectTemplateValues<TemplateData> =
    IsRawApiSelectTemplate<TemplateData> extends true
        ? undefined
        : TemplateData extends {
                readonly type: ComponentType.StringSelect;
                readonly options: readonly (infer Option extends {
                    readonly value: string;
                })[];
            }
          ? [Option] extends [never]
              ? undefined
              : string extends Option["value"]
                ? undefined
                : readonly Option["value"][]
          : undefined;

const isRawApiSelectTemplate = (template: Template) =>
    "custom_id" in template ||
    "min_values" in template ||
    "max_values" in template;

/** The keys a select-menu handler's type argument may set. */
export type SelectMenuSpec = {
    componentType?: SelectMenuType;
    params?: ParamsDefinition;
    input?: AnyInputDefinition;
    values?: readonly string[];
};

type SpecType<Spec> = Spec extends {
    componentType: infer Type extends SelectMenuType;
}
    ? Type
    : ComponentType.StringSelect;

type SpecValues<Spec> = Spec extends {
    values: infer Values extends readonly string[];
}
    ? Values
    : undefined;

type ValuesContext<Values> = Values extends readonly string[]
    ? { readonly values: Values }
    : unknown;

/** The context guards and input resolvers see: params and typed values, never input. */
type SelectMenuBaseContext<
    Type extends SelectMenuType = ComponentType.StringSelect,
    Params extends ParamsDefinition | undefined = undefined,
    Values extends readonly string[] | undefined = undefined,
> = InteractionContext<MappedInteractionTypes[Type]> &
    ParamsContext<Params> &
    ValuesContext<Values>;

export type SelectMenuInputDefinition<
    Type extends SelectMenuType = ComponentType.StringSelect,
    Params extends ParamsDefinition | undefined = undefined,
    Values extends readonly string[] | undefined = undefined,
> = CommandInputDefinition<SelectMenuBaseContext<Type, Params, Values>>;

/** A select-menu type argument: known keys, and input whose resolver accepts the context. */
export type ValidSelectMenuSpec<Spec> = SelectMenuSpec &
    KnownKeys<Spec, SelectMenuSpec> & {
        input?: SelectMenuInputDefinition<
            SpecType<Spec>,
            SpecParams<Spec>,
            SpecValues<Spec>
        >;
    };

/** The context for a spec the caller built, so its keys are already known. */
type SelectMenuContextOf<Spec> = SelectMenuBaseContext<
    SpecType<Spec>,
    SpecParams<Spec>,
    SpecValues<Spec>
> &
    InputContext<SpecInput<Spec>>;

export type SelectMenuContext<
    Spec extends ValidSelectMenuSpec<Spec> = EmptySpec,
> = SelectMenuContextOf<Spec>;

type SelectMenuRun<Spec> = (ctx: SelectMenuContextOf<Spec>) => HandlerResult;

type SelectRouteOptions<
    Params,
    Type extends SelectMenuType,
    TemplateData,
> = Params extends ParamsDefinition
    ?
          | {
                params: Params;
                customId?: never;
                template: TemplateData & ParamsSelectMenuTemplate;
                componentType?: never;
            }
          | {
                params: Params;
                customId?: never;
                template?: never;
                componentType: Type;
            }
    :
          | {
                customId: string;
                params?: never;
                template?: never;
                componentType: Type;
            }
          | {
                template: TemplateData & SelectMenuTemplate;
                params?: never;
                customId?: never;
                componentType?: never;
            };

export type SelectMenuHandlerOptions<Spec extends SelectMenuSpec = EmptySpec> =
    {
        /** Defer a reply (`true`) or source-message update (`"update"`) after guards. */
        defer?: HandlerDefer;
        /** Default visibility for responses and reply deferrals; defaults to `true`. */
        ephemeral?: boolean;
        /** Guards run before input, so they see params and typed values, never `ctx.input`. */
        guards?: readonly GuardProvider<
            SelectMenuBaseContext<
                SpecType<Spec>,
                SpecParams<Spec>,
                SpecValues<Spec>
            >
        >[];
    } & InputOptions<
        SpecInput<Spec>,
        SelectMenuInputDefinition<
            SpecType<Spec>,
            SpecParams<Spec>,
            SpecValues<Spec>
        >
    > &
        SelectRouteOptions<
            SpecParams<Spec>,
            SpecType<Spec>,
            SelectMenuTemplate<SpecType<Spec>>
        >;

export class SelectMenuHandler<Spec extends SelectMenuSpec = EmptySpec> {
    readonly template: AnySelectMenuTemplate | undefined;
    readonly componentType: SpecType<Spec>;
    readonly hasTypedValues: boolean;
    readonly params: ParamsDefinition | undefined;
    /** The exact custom ID, or the route for a params handler. */
    readonly customId: string;
    readonly defer: HandlerDefer;
    readonly ephemeral: boolean;
    readonly guards: readonly GuardProvider<
        InteractionContext<MappedInteractionTypes[SpecType<Spec>]>
    >[];

    readonly input: AnyInputDefinition | undefined;
    // Stored loosely so handlers of different specs stay assignable to each
    // other; run() restores the type.
    readonly #run: (ctx: never) => HandlerResult;

    constructor(
        options: SelectMenuHandlerOptions<Spec> & {
            run: SelectMenuRun<Spec>;
        },
    ) {
        const raw = options as Record<string, unknown>;
        const template = raw.template as Template | undefined;

        this.params = validateParams(options.params);
        this.customId = handlerCustomId(
            "Select menu",
            raw.customId,
            this.params,
            template,
        );

        if (template !== undefined && raw.componentType !== undefined) {
            throw new TypeError(
                "Select menu handlers with a template take their componentType from the template; remove componentType.",
            );
        }

        const resolvedType =
            template !== undefined
                ? (template as Record<string, unknown>).type
                : raw.componentType;

        if (!selectMenuTypes.includes(resolvedType)) {
            throw new TypeError(
                template !== undefined
                    ? "Select menu templates must have a select component type."
                    : "Select menu handlers require a select componentType.",
            );
        }

        this.componentType = resolvedType as SpecType<Spec>;
        this.template = template as AnySelectMenuTemplate | undefined;
        this.hasTypedValues =
            template !== undefined &&
            this.componentType === ComponentType.StringSelect &&
            !isRawApiSelectTemplate(template);

        const response = validateResponseOptions<HandlerDefer>(
            "Select menu handlers",
            options,
            { update: true },
        );
        this.defer = response.defer;
        this.ephemeral = response.ephemeral;

        this.input = validateInput(
            options.input as SelectMenuInputDefinition | undefined,
        );

        this.guards = freezeGuards(
            "Select menu",
            options.guards as
                | readonly GuardProvider<
                      InteractionContext<MappedInteractionTypes[SpecType<Spec>]>
                  >[]
                | undefined,
        );

        this.#run = options.run;
    }

    run(ctx: SelectMenuContextOf<Spec>): HandlerResult {
        return this.#run(ctx as never);
    }
}

type ResolvedSelectType<
    Type extends SelectMenuType,
    TemplateData,
> = TemplateData extends { readonly type: infer Kind extends SelectMenuType }
    ? Kind
    : Type;

type DefinedSelectMenuSpec<
    Type extends SelectMenuType,
    TemplateData,
    Params,
    Schema extends CommandInputSchema | undefined,
    Result,
> = InferredSpec<{
    componentType: ResolvedSelectType<Type, TemplateData>;
    params: Params;
    values: SelectTemplateValues<TemplateData>;
    input: InferredInput<
        Schema,
        Result,
        SelectMenuBaseContext<
            ResolvedSelectType<Type, TemplateData>,
            Params & (ParamsDefinition | undefined),
            SelectTemplateValues<TemplateData>
        >
    >;
}>;

/**
 * Defines a select-menu handler. With a `template`, the menu kind comes from
 * `template.type` and camelCase string selects infer typed `ctx.values`.
 * Without a template, pass `componentType`.
 */
export const defineSelectMenu = <
    const Type extends SelectMenuType = ComponentType.StringSelect,
    const TemplateData extends AnySelectMenuTemplate | undefined = undefined,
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
            SelectMenuBaseContext<
                ResolvedSelectType<Type, TemplateData>,
                Params,
                SelectTemplateValues<TemplateData>
            >
        >;
        guards?: readonly GuardProvider<
            SelectMenuBaseContext<
                ResolvedSelectType<Type, TemplateData>,
                Params,
                SelectTemplateValues<TemplateData>
            >
        >[];
        run: SelectMenuRun<
            DefinedSelectMenuSpec<Type, TemplateData, Params, Schema, Result>
        >;
    } & SelectRouteOptions<NoInfer<Params>, Type, TemplateData>,
): SelectMenuHandler<
    DefinedSelectMenuSpec<Type, TemplateData, Params, Schema, Result>
> => {
    if (typeof options?.run !== "function") {
        throw new TypeError(
            "Select menu handlers must provide a run() function.",
        );
    }

    // The options match the inferred spec; TypeScript can't relate the two
    // forms while the type parameters are still generic.
    const handler = new SelectMenuHandler<
        DefinedSelectMenuSpec<Type, TemplateData, Params, Schema, Result>
    >(options as never);

    Object.freeze(handler);

    return handler;
};

export type AnySelectMenuHandler =
    | SelectMenuHandler<{ componentType: ComponentType.StringSelect }>
    | SelectMenuHandler<{ componentType: ComponentType.UserSelect }>
    | SelectMenuHandler<{ componentType: ComponentType.RoleSelect }>
    | SelectMenuHandler<{ componentType: ComponentType.MentionableSelect }>
    | SelectMenuHandler<{ componentType: ComponentType.ChannelSelect }>;
