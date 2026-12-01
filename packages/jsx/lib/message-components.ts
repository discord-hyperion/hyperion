import type {
    APIMessageComponentEmoji,
    ButtonStyle,
    ChannelType,
} from "discord-api-types/v10";
import { type Child, primitive } from "./runtime.ts";

type InteractiveButtonStyle =
    | ButtonStyle.Primary
    | ButtonStyle.Secondary
    | ButtonStyle.Success
    | ButtonStyle.Danger;

type ButtonProps =
    | {
          customId?: string | undefined;
          style:
              | "primary"
              | "secondary"
              | "success"
              | "danger"
              | InteractiveButtonStyle;
          children?: Child;
          emoji?: APIMessageComponentEmoji;
          disabled?: boolean | undefined;
          url?: never;
          skuId?: never;
      }
    | {
          url: string;
          children?: Child;
          emoji?: APIMessageComponentEmoji;
          disabled?: boolean | undefined;
          customId?: never;
          style?: never;
          skuId?: never;
      }
    | {
          skuId: string;
          disabled?: boolean | undefined;
          customId?: never;
          style?: never;
          url?: never;
          emoji?: never;
          children?: never;
      };

export const ActionRow = primitive<{ children?: Child }>("ActionRow", [
    "children",
]);
export const Button = primitive<ButtonProps>("Button", [
    "children",
    "customId",
    "style",
    "url",
    "skuId",
    "emoji",
    "disabled",
]);

/**
 * Props every select menu shares. `customId` may be omitted only in standalone
 * template renderers; message rows and modals require it. `disabled` is for
 * messages and `required` for modals.
 */
type SelectProps = {
    customId?: string | undefined;
    placeholder?: string | undefined;
    minValues?: number | undefined;
    maxValues?: number | undefined;
    disabled?: boolean | undefined;
    required?: boolean | undefined;
};

const selectProps = [
    "customId",
    "placeholder",
    "minValues",
    "maxValues",
    "disabled",
    "required",
] as const;

export const StringSelect = Object.assign(
    primitive<SelectProps & { children?: Child }>("StringSelect", [
        "children",
        ...selectProps,
    ]),
    {
        Option: primitive<{
            label: string;
            value: string;
            description?: string | undefined;
            emoji?: APIMessageComponentEmoji | undefined;
            default?: boolean | undefined;
            children?: never;
        }>("StringSelect.Option", [
            "label",
            "value",
            "description",
            "emoji",
            "default",
        ]),
    },
);

/** Picks users; default selections are user IDs. */
export const UserSelect = primitive<
    SelectProps & { defaultUsers?: readonly string[] | undefined }
>("UserSelect", [...selectProps, "defaultUsers"]);

/** Picks roles; default selections are role IDs. */
export const RoleSelect = primitive<
    SelectProps & { defaultRoles?: readonly string[] | undefined }
>("RoleSelect", [...selectProps, "defaultRoles"]);

/** Picks users or roles; defaults are given separately as user and role IDs. */
export const MentionableSelect = primitive<
    SelectProps & {
        defaultUsers?: readonly string[] | undefined;
        defaultRoles?: readonly string[] | undefined;
    }
>("MentionableSelect", [...selectProps, "defaultUsers", "defaultRoles"]);

/** Picks channels, optionally limited to some channel types. */
export const ChannelSelect = primitive<
    SelectProps & {
        defaultChannels?: readonly string[] | undefined;
        channelTypes?: readonly ChannelType[] | undefined;
    }
>("ChannelSelect", [...selectProps, "defaultChannels", "channelTypes"]);
