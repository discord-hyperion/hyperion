import {
    ComponentType,
    type InteractionEditReplyOptions,
    type InteractionReplyOptions,
    type Message,
    MessageFlags,
    MessageFlagsBitField,
} from "discord.js";
import type { Logger } from "pino";
import type {
    InteractionContext,
    RepliableInteraction,
    Reply,
    ReplyPayload,
} from "../contexts/index.ts";
import type { Guard } from "../guards/index.ts";
import type { HandlerDefer } from "../util/handler-response.ts";

export type ExecutionStage =
    | "params"
    | "guards"
    | "defer"
    | "input"
    | "handler";

export type ErrorFailure =
    | { readonly kind: "unavailable" }
    | { readonly kind: "rejected"; readonly guard: Guard<never> }
    | {
          readonly kind: "failed";
          readonly stage: ExecutionStage;
          readonly error: unknown;
      };

export type ErrorResponseHandler = (
    ctx: InteractionContext,
    failure: ErrorFailure,
) => void | Promise<void>;

export type HandlerKind = "command" | "button" | "select-menu" | "modal";

const layoutComponentTypes = new Set<number>([
    ComponentType.Container,
    ComponentType.TextDisplay,
    ComponentType.Section,
    ComponentType.MediaGallery,
    ComponentType.Separator,
    ComponentType.File,
    ComponentType.Thumbnail,
]);

const readComponentType = (component: unknown): number | undefined => {
    if (!component || typeof component !== "object") return undefined;

    if ("type" in component && typeof component.type === "number") {
        return component.type;
    }

    if ("toJSON" in component && typeof component.toJSON === "function") {
        const serialized = (
            component.toJSON as (validate?: boolean) => unknown
        )(false);

        if (
            serialized &&
            typeof serialized === "object" &&
            "type" in serialized &&
            typeof serialized.type === "number"
        ) {
            return serialized.type;
        }
    }

    return undefined;
};

/** True when any top-level component is a layout component. */
export const hasLayoutComponents = (components: unknown): boolean =>
    Array.isArray(components) &&
    components.some(component => {
        const type = readComponentType(component);

        return type !== undefined && layoutComponentTypes.has(type);
    });

const normalizeReplyPayload = (payload: ReplyPayload) => {
    if (typeof payload === "string") {
        return {
            rest: { content: payload } as Record<string, unknown>,
            ephemeral: undefined as boolean | undefined,
            baseFlags: 0,
        };
    }

    const { ephemeral, flags, ...rest } = payload;

    if (ephemeral !== undefined && typeof ephemeral !== "boolean") {
        throw new TypeError("Reply ephemeral must be a boolean.");
    }

    const resolved = new MessageFlagsBitField(
        flags as ConstructorParameters<typeof MessageFlagsBitField>[0],
    );

    if (resolved.has(MessageFlags.Ephemeral)) {
        throw new TypeError(
            "Pass ephemeral on the reply payload instead of flags.",
        );
    }

    if (hasLayoutComponents(rest.components)) {
        resolved.add(MessageFlags.IsComponentsV2);
    }

    return {
        rest: rest as Record<string, unknown>,
        ephemeral,
        baseFlags: resolved.bitfield,
    };
};

/** Defer an interaction according to a handler's `defer` and `ephemeral` options. */
export const deferInteraction = async (
    interaction: RepliableInteraction,
    mode: HandlerDefer,
    ephemeral: boolean,
) => {
    if (!mode || interaction.deferred || interaction.replied) return;

    if (mode !== "update") {
        await interaction.deferReply(
            ephemeral ? { flags: MessageFlags.Ephemeral } : undefined,
        );

        return;
    }

    if (interaction.isMessageComponent()) {
        await interaction.deferUpdate();

        return;
    }

    if (interaction.isModalSubmit() && interaction.isFromMessage()) {
        await interaction.deferUpdate();

        return;
    }

    throw new TypeError(
        'Handler defer: "update" needs an interaction from a message, such as a component or a modal it opened.',
    );
};

export type Responder = {
    readonly reply: Reply;
    readonly replyWithDefault: (defaultEphemeral: boolean) => Reply;
    readonly sendBuiltInError: (
        content: string,
        logger: Logger,
        kind: HandlerKind,
    ) => Promise<void>;
};

/** Create a serialized per-invocation responder for one repliable interaction. */
export const createResponder = (
    interaction: RepliableInteraction,
    defaultEphemeral: boolean,
): Responder => {
    let tail: Promise<void> = Promise.resolve();
    let sent = false;

    const enqueue = <Result>(task: () => Promise<Result>): Promise<Result> => {
        const run = tail.then(task, task);
        tail = run.then(
            () => undefined,
            () => undefined,
        );

        return run;
    };

    const replyWithDefault = (fallbackEphemeral: boolean): Reply => {
        return payload =>
            enqueue(async (): Promise<Message> => {
                const { rest, ephemeral, baseFlags } =
                    normalizeReplyPayload(payload);
                const alreadyResponded = sent || interaction.replied;
                const pendingUpdateDeferral =
                    !alreadyResponded &&
                    !interaction.isCommand() &&
                    interaction.deferred &&
                    interaction.ephemeral === null;
                const pendingReplyDeferral =
                    !alreadyResponded &&
                    interaction.deferred &&
                    !pendingUpdateDeferral;

                if (alreadyResponded || pendingUpdateDeferral) {
                    const isEphemeral = ephemeral ?? fallbackEphemeral;
                    const flags =
                        baseFlags | (isEphemeral ? MessageFlags.Ephemeral : 0);

                    const message = await interaction.followUp({
                        ...rest,
                        ...(flags ? { flags } : {}),
                    } as InteractionReplyOptions);

                    sent = true;

                    return message;
                }

                if (pendingReplyDeferral) {
                    if (
                        ephemeral !== undefined &&
                        typeof interaction.ephemeral === "boolean" &&
                        ephemeral !== interaction.ephemeral
                    ) {
                        throw new Error(
                            `Cannot send ${ephemeral ? "an ephemeral" : "a public"} initial response because the deferral is already ${interaction.ephemeral ? "ephemeral" : "public"}.`,
                        );
                    }

                    const message = await interaction.editReply({
                        ...rest,
                        ...(baseFlags ? { flags: baseFlags } : {}),
                    } as InteractionEditReplyOptions);

                    sent = true;

                    return message;
                }

                const isEphemeral = ephemeral ?? fallbackEphemeral;
                const flags =
                    baseFlags | (isEphemeral ? MessageFlags.Ephemeral : 0);

                const response = await interaction.reply({
                    ...rest,
                    ...(flags ? { flags } : {}),
                    withResponse: true,
                } as InteractionReplyOptions & { withResponse: true });

                sent = true;
                const message = response?.resource?.message;

                if (!message) {
                    throw new Error(
                        "Discord did not return the initial response message.",
                    );
                }

                return message;
            });
    };

    const sendBuiltInError = (
        content: string,
        logger: Logger,
        kind: HandlerKind,
    ) =>
        enqueue(async () => {
            try {
                const alreadyResponded = sent || interaction.replied;
                // deferUpdate() leaves ephemeral null: editing its reply would replace
                // the source message. Send an ephemeral follow-up in that state instead.
                const pendingUpdateDeferral =
                    !alreadyResponded &&
                    !interaction.isCommand() &&
                    interaction.deferred &&
                    interaction.ephemeral === null;
                const pendingReplyDeferral =
                    !alreadyResponded &&
                    interaction.deferred &&
                    !pendingUpdateDeferral;

                if (alreadyResponded || pendingUpdateDeferral) {
                    await interaction.followUp({
                        content,
                        flags: MessageFlags.Ephemeral,
                    });

                    sent = true;
                } else if (pendingReplyDeferral) {
                    try {
                        await interaction.editReply({ content });
                        sent = true;
                    } catch (err) {
                        // A deferred reply already edited into a layout message
                        // cannot take content, so fall back to an ephemeral follow-up.
                        logger.debug(
                            { event: `${kind}.error-response.fallback`, err },
                            `Editing the ${kind} reply failed; sending a follow-up`,
                        );

                        await interaction.followUp({
                            content,
                            flags: MessageFlags.Ephemeral,
                        });

                        sent = true;
                    }
                } else {
                    await interaction.reply({
                        content,
                        flags: MessageFlags.Ephemeral,
                    });

                    sent = true;
                }
            } catch (err) {
                logger.error(
                    { event: `${kind}.error-response.failed`, err },
                    `Failed to send ${kind} error response`,
                );
            }
        });

    return {
        reply: replyWithDefault(defaultEphemeral),
        replyWithDefault,
        sendBuiltInError,
    };
};
