import {
    type APIMessageComponentEmoji,
    type APISelectMenuOption,
    type APIStringSelectComponent,
    ComponentType,
} from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import {
    buildSelectBase,
    type Placement,
    plainString,
} from "./render-select.ts";
import { type Child, expand, type Node } from "./runtime.ts";
import { validateSelect } from "./validate.ts";

const buildOption = (node: Node): APISelectMenuOption => {
    const option: APISelectMenuOption = {
        label: plainString(node, "label"),
        value: plainString(node, "value"),
    };

    if (node.props.description !== undefined) {
        option.description = plainString(node, "description");
    }

    if (node.props.emoji !== undefined) {
        option.emoji = structuredClone(
            node.props.emoji,
        ) as APIMessageComponentEmoji;
    }

    if (node.props.default !== undefined) {
        option.default = node.props.default as boolean;
    }

    return option;
};

/** Construct without validating; callers validate at the appropriate boundary. */
export const buildStringSelect = (
    node: Node,
    placement: Placement,
): APIStringSelectComponent => {
    const base = buildSelectBase(node, placement);
    const values: { value: string; path: string }[] = [];
    const options: APISelectMenuOption[] = [];
    const children = expand(
        node.props.children,
        `${node.path}.options`,
        node.depth,
    );

    for (const [index, option] of children.entries()) {
        const path = `${node.path}.options[${index}]`;

        if (
            typeof option !== "object" ||
            option.name !== "StringSelect.Option"
        ) {
            throw new JSXRenderError(path, "Expected a StringSelect.Option.");
        }

        const current = { ...option, path };
        const value = plainString(current, "value");
        const duplicate = values.find(entry => entry.value === value);

        if (duplicate) {
            throw new JSXRenderError(
                path,
                `Duplicate option value; first declared at ${duplicate.path}.`,
            );
        }

        values.push({ value, path });
        options.push(buildOption(current));
    }

    return {
        type: ComponentType.StringSelect,
        ...base,
        options,
    } as APIStringSelectComponent;
};

/** Render one string-select component as Discord API data. */
export const renderStringSelect = (view: Child): APIStringSelectComponent => {
    const roots = expand(view, "root");
    const root = roots[0];

    if (
        roots.length !== 1 ||
        !root ||
        typeof root !== "object" ||
        root.name !== "StringSelect"
    ) {
        throw new JSXRenderError("root", "Expected exactly one StringSelect.");
    }

    const menu = buildStringSelect(
        { ...root, path: "StringSelect" },
        "template",
    );

    try {
        validateSelect(menu, false);
    } catch (cause) {
        throw new JSXRenderError(
            "StringSelect",
            "String select validation failed.",
            { cause },
        );
    }

    return menu;
};
