import {
    type APIChannelSelectComponent,
    type APIMentionableSelectComponent,
    type APIRoleSelectComponent,
    type APISelectMenuDefaultValue,
    type APIUserSelectComponent,
    type ChannelType,
    ComponentType,
    SelectMenuDefaultValueType,
} from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import type { Node } from "./runtime.ts";

/** Where a select is rendered: a standalone template, a message row, or a modal label. */
export type Placement = "template" | "message" | "modal";

export const selectNames = new Set([
    "StringSelect",
    "UserSelect",
    "RoleSelect",
    "MentionableSelect",
    "ChannelSelect",
]);

export type SelectBaseData = {
    custom_id?: string;
    placeholder?: string;
    min_values?: number;
    max_values?: number;
    disabled?: boolean;
    required?: boolean;
};

export const plainString = (node: Node, prop: string) => {
    const value = node.props[prop];

    if (typeof value !== "string") {
        throw new JSXRenderError(
            `${node.path}.${prop}`,
            "Expected an explicit plain string.",
        );
    }

    return value;
};

/** IDs given as an array of plain strings, copied so later edits don't leak in. */
const ids = (node: Node, prop: string): string[] => {
    const value = node.props[prop];

    if (
        !Array.isArray(value) ||
        !value.every(item => typeof item === "string")
    ) {
        throw new JSXRenderError(
            `${node.path}.${prop}`,
            "Expected an array of ID strings.",
        );
    }

    return [...value];
};

/**
 * Build the shared select props. Standalone templates may omit `customId`;
 * message rows and modals require it. Discord rejects `disabled` in modals and
 * ignores `required` in messages, so `required` passes through.
 */
export const buildSelectBase = (
    node: Node,
    placement: Placement,
): SelectBaseData => {
    const base: SelectBaseData = {};

    if (placement !== "template" || node.props.customId !== undefined) {
        base.custom_id = plainString(node, "customId");
    }

    if (node.props.placeholder !== undefined) {
        base.placeholder = plainString(node, "placeholder");
    }

    if (node.props.minValues !== undefined) {
        base.min_values = node.props.minValues as number;
    }

    if (node.props.maxValues !== undefined) {
        base.max_values = node.props.maxValues as number;
    }

    if (node.props.disabled !== undefined) {
        if (placement === "modal") {
            throw new JSXRenderError(
                `${node.path}.disabled`,
                "Modals can't contain disabled components; remove disabled.",
            );
        }

        base.disabled = node.props.disabled as boolean;
    }

    if (node.props.required !== undefined) {
        base.required = node.props.required as boolean;
    }

    return base;
};

export type EntitySelectComponent =
    | APIUserSelectComponent
    | APIRoleSelectComponent
    | APIMentionableSelectComponent
    | APIChannelSelectComponent;

/** Build a user, role, mentionable, or channel select without validating it. */
export const buildSelect = (
    node: Node,
    placement: Placement,
): EntitySelectComponent => {
    const base = buildSelectBase(node, placement);
    const has = (prop: string) => node.props[prop] !== undefined;

    switch (node.name) {
        case "UserSelect": {
            const menu: Omit<APIUserSelectComponent, "custom_id"> &
                SelectBaseData = {
                type: ComponentType.UserSelect,
                ...base,
            };

            if (has("defaultUsers")) {
                menu.default_values = ids(node, "defaultUsers").map(id => ({
                    id,
                    type: SelectMenuDefaultValueType.User,
                }));
            }

            return menu as APIUserSelectComponent;
        }

        case "RoleSelect": {
            const menu: Omit<APIRoleSelectComponent, "custom_id"> &
                SelectBaseData = {
                type: ComponentType.RoleSelect,
                ...base,
            };

            if (has("defaultRoles")) {
                menu.default_values = ids(node, "defaultRoles").map(id => ({
                    id,
                    type: SelectMenuDefaultValueType.Role,
                }));
            }

            return menu as APIRoleSelectComponent;
        }

        case "MentionableSelect": {
            const menu: Omit<APIMentionableSelectComponent, "custom_id"> &
                SelectBaseData = {
                type: ComponentType.MentionableSelect,
                ...base,
            };
            const defaults: APISelectMenuDefaultValue<
                | SelectMenuDefaultValueType.User
                | SelectMenuDefaultValueType.Role
            >[] = [];

            if (has("defaultUsers")) {
                for (const id of ids(node, "defaultUsers")) {
                    defaults.push({
                        id,
                        type: SelectMenuDefaultValueType.User,
                    });
                }
            }

            if (has("defaultRoles")) {
                for (const id of ids(node, "defaultRoles")) {
                    defaults.push({
                        id,
                        type: SelectMenuDefaultValueType.Role,
                    });
                }
            }

            if (defaults.length > 0) {
                menu.default_values = defaults;
            }

            return menu as APIMentionableSelectComponent;
        }

        default: {
            const menu: Omit<APIChannelSelectComponent, "custom_id"> &
                SelectBaseData = {
                type: ComponentType.ChannelSelect,
                ...base,
            };

            if (has("defaultChannels")) {
                menu.default_values = ids(node, "defaultChannels").map(id => ({
                    id,
                    type: SelectMenuDefaultValueType.Channel,
                }));
            }

            if (has("channelTypes")) {
                menu.channel_types = structuredClone(
                    node.props.channelTypes,
                ) as ChannelType[];
            }

            return menu as APIChannelSelectComponent;
        }
    }
};
