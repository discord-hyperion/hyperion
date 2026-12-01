import type {
    APIChannelSelectComponent,
    APIMentionableSelectComponent,
    APIRoleSelectComponent,
    APIUserSelectComponent,
} from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import { buildSelect } from "./render-select.ts";
import { type Child, expand } from "./runtime.ts";
import { validateSelect } from "./validate.ts";

type EntitySelectData = {
    UserSelect: APIUserSelectComponent;
    RoleSelect: APIRoleSelectComponent;
    MentionableSelect: APIMentionableSelectComponent;
    ChannelSelect: APIChannelSelectComponent;
};

const renderer =
    <Name extends keyof EntitySelectData>(name: Name) =>
    (view: Child): EntitySelectData[Name] => {
        const roots = expand(view, "root");
        const root = roots[0];

        if (
            roots.length !== 1 ||
            !root ||
            typeof root !== "object" ||
            root.name !== name
        ) {
            throw new JSXRenderError("root", `Expected exactly one ${name}.`);
        }

        const menu = buildSelect(
            { ...root, path: name },
            "template",
        ) as EntitySelectData[Name];

        try {
            validateSelect(menu, false);
        } catch (cause) {
            throw new JSXRenderError(name, `${name} validation failed.`, {
                cause,
            });
        }

        return menu;
    };

/** Render one user-select component as Discord API data. */
export const renderUserSelect = renderer("UserSelect");

/** Render one role-select component as Discord API data. */
export const renderRoleSelect = renderer("RoleSelect");

/** Render one mentionable-select component as Discord API data. */
export const renderMentionableSelect = renderer("MentionableSelect");

/** Render one channel-select component as Discord API data. */
export const renderChannelSelect = renderer("ChannelSelect");
