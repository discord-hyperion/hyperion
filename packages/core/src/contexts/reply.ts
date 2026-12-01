import type {
    ActionRowData,
    APIActionRowComponent,
    APIComponentInActionRow,
    APIComponentInMessageActionRow,
    APIMessageTopLevelComponent,
    APIThumbnailComponent,
    BitFieldResolvable,
    ComponentType,
    InteractionReplyOptions,
    JSONEncodable,
    Message,
    MessageActionRowComponentData,
    MessageFlags,
    ThumbnailComponentData,
    TopLevelComponentData,
} from "discord.js";

/** Flag names callers may pass to `ctx.reply()`; visibility and layout are managed by Hyperion. */
export type ReplyFlagName =
    | "SuppressEmbeds"
    | "SuppressNotifications"
    | "IsVoiceMessage";

/** Numeric flags callers may pass to `ctx.reply()`; visibility and layout are managed by Hyperion. */
export type ReplyFlagBit =
    | MessageFlags.SuppressEmbeds
    | MessageFlags.SuppressNotifications
    | MessageFlags.IsVoiceMessage;

export type ReplyFlags = BitFieldResolvable<ReplyFlagName, ReplyFlagBit>;

export type ActionRowReplyComponent =
    | {
          readonly type: ComponentType.ActionRow;
          readonly id?: number;
          readonly components: readonly (
              | APIComponentInMessageActionRow
              | JSONEncodable<APIComponentInMessageActionRow>
              | MessageActionRowComponentData
          )[];
      }
    | ActionRowData<
          | JSONEncodable<APIComponentInMessageActionRow>
          | MessageActionRowComponentData
      >
    | APIActionRowComponent<APIComponentInMessageActionRow>
    | JSONEncodable<APIActionRowComponent<APIComponentInActionRow>>;

export type LayoutReplyComponent =
    | APIMessageTopLevelComponent
    | JSONEncodable<APIMessageTopLevelComponent>
    | TopLevelComponentData
    | APIThumbnailComponent
    | JSONEncodable<APIThumbnailComponent>
    | ThumbnailComponentData;

type ReplyBaseOptions = Omit<
    InteractionReplyOptions,
    "components" | "content" | "embeds" | "flags" | "withResponse"
> & {
    ephemeral?: boolean;
};

/** Standard response payload: plain content, embeds, and/or action rows. */
export type StandardReplyOptions = ReplyBaseOptions & {
    content?: string;
    embeds?: InteractionReplyOptions["embeds"];
    components?: readonly ActionRowReplyComponent[];
    flags?: ReplyFlags | undefined;
};

/** Layout message payload: layout components (and optional action rows), without content or embeds. */
export type LayoutReplyOptions = ReplyBaseOptions & {
    content?: never;
    embeds?: never;
    components: readonly (ActionRowReplyComponent | LayoutReplyComponent)[];
    flags?: ReplyFlags | undefined;
};

/** Layout message rendered by `@hyperion-js/jsx`'s `renderMessage()`, optionally combined with extra options. */
export type RenderedLayoutReplyOptions = ReplyBaseOptions & {
    content?: never;
    embeds?: never;
    components: readonly (ActionRowReplyComponent | LayoutReplyComponent)[];
    flags: readonly ["IsComponentsV2"];
};

export type ReplyOptions =
    | StandardReplyOptions
    | LayoutReplyOptions
    | RenderedLayoutReplyOptions;

export type ReplyPayload = string | ReplyOptions;

/** Sends the initial response or a follow-up in order, resolving to the sent message. */
export type Reply = (payload: ReplyPayload) => Promise<Message>;
