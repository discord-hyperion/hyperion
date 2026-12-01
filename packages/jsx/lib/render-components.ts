import {
    type APIActionRowComponent,
    type APIButtonComponent,
    type APIButtonComponentWithCustomId,
    type APIButtonComponentWithSKUId,
    type APIButtonComponentWithURL,
    type APIComponentInMessageActionRow,
    type APIMessageComponentEmoji,
    ButtonStyle,
    ComponentType,
} from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import { buildSelect, selectNames } from "./render-select.ts";
import { buildStringSelect } from "./render-string-select.ts";
import { type Child, expand, type Node, type Value } from "./runtime.ts";
import { renderTextContent } from "./text.ts";
import { validateActionRow, validateButton } from "./validate.ts";

const buttonNode = (value: Value | undefined, path: string): Node => {
    if (typeof value !== "object" || value.name !== "Button") {
        throw new JSXRenderError(path, "Expected a Button.");
    }

    return { ...value, path };
};

const interactiveStyle = (node: Node) => {
    switch (node.props.style) {
        case "primary":
        case ButtonStyle.Primary:
            return ButtonStyle.Primary;
        case "secondary":
        case ButtonStyle.Secondary:
            return ButtonStyle.Secondary;
        case "success":
        case ButtonStyle.Success:
            return ButtonStyle.Success;
        case "danger":
        case ButtonStyle.Danger:
            return ButtonStyle.Danger;
        default:
            throw new JSXRenderError(
                node.path,
                "Expected an explicit interactive button style.",
            );
    }
};

export const buildButton = (
    node: Node,
    requireCustomId: boolean,
): APIButtonComponent => {
    const link = node.props.url !== undefined;
    const premium = node.props.skuId !== undefined;

    if (premium) {
        if (
            "url" in node.props ||
            "customId" in node.props ||
            "style" in node.props ||
            "emoji" in node.props
        ) {
            throw new JSXRenderError(
                node.path,
                "Premium buttons cannot specify url, customId, style, or emoji.",
            );
        }

        if (
            expand(node.props.children, `${node.path}.label`, node.depth)
                .length > 0
        ) {
            throw new JSXRenderError(
                node.path,
                "Premium buttons cannot have a label.",
            );
        }

        if (typeof node.props.skuId !== "string") {
            throw new JSXRenderError(
                node.path,
                "Premium buttons require an explicit string skuId.",
            );
        }

        return {
            type: ComponentType.Button,
            style: ButtonStyle.Premium,
            sku_id: node.props.skuId,
            ...(node.props.disabled === undefined
                ? {}
                : { disabled: node.props.disabled as boolean }),
        } satisfies APIButtonComponentWithSKUId;
    }

    if (
        link &&
        ("customId" in node.props ||
            "style" in node.props ||
            "skuId" in node.props)
    ) {
        throw new JSXRenderError(
            node.path,
            "Link buttons cannot specify customId, style, or skuId.",
        );
    }

    if (link && typeof node.props.url !== "string") {
        throw new JSXRenderError(
            node.path,
            "Link buttons require an explicit string URL.",
        );
    }

    const label = renderTextContent(
        node.props.children,
        `${node.path}.label`,
        node.depth,
        { plain: true },
    );
    const shared: {
        label?: string;
        emoji?: APIMessageComponentEmoji;
        disabled?: boolean;
    } = {};

    if (label.length) {
        shared.label = label;
    }

    if (node.props.emoji !== undefined) {
        shared.emoji = structuredClone(
            node.props.emoji,
        ) as APIMessageComponentEmoji;
    }

    if (node.props.disabled !== undefined) {
        shared.disabled = node.props.disabled as boolean;
    }

    if (link) {
        return {
            type: ComponentType.Button,
            style: ButtonStyle.Link,
            url: node.props.url as string,
            ...shared,
        } satisfies APIButtonComponentWithURL;
    }

    const style = interactiveStyle(node);
    const { customId } = node.props;

    if (requireCustomId && typeof customId !== "string") {
        throw new JSXRenderError(
            node.path,
            "Interactive buttons require an explicit customId.",
        );
    }

    if (customId !== undefined && typeof customId !== "string") {
        throw new JSXRenderError(
            node.path,
            "Interactive buttons require an explicit string customId.",
        );
    }

    return {
        type: ComponentType.Button,
        style,
        ...(customId === undefined ? {} : { custom_id: customId }),
        ...shared,
    } as APIButtonComponentWithCustomId;
};

/** Render one interactive button as Discord API data. */
export const renderButton = (view: Child): APIButtonComponentWithCustomId => {
    const roots = expand(view, "root");

    if (roots.length !== 1) {
        throw new JSXRenderError(
            "root",
            "Expected exactly one interactive Button.",
        );
    }

    const button = buildButton(buttonNode(roots[0], "Button"), false);

    if (
        button.style === ButtonStyle.Link ||
        button.style === ButtonStyle.Premium
    ) {
        throw new JSXRenderError(
            "Button",
            "renderButton accepts only interactive buttons; render link and premium buttons inside action rows or sections.",
        );
    }

    try {
        validateButton(button, false);
    } catch (cause) {
        throw new JSXRenderError("Button", "Button validation failed.", {
            cause,
        });
    }

    return button as APIButtonComponentWithCustomId;
};

export type DeclaredIds = { id: string; path: string }[];

/** Reject a custom ID already declared in the same render. */
export const declareId = (ids: DeclaredIds, id: string, path: string) => {
    const duplicate = ids.find(entry => entry.id === id);

    if (duplicate) {
        throw new JSXRenderError(
            path,
            `Duplicate component custom ID; first declared at ${duplicate.path}.`,
        );
    }

    ids.push({ id, path });
};

const modalOnlyControls = new Set([
    "Modal.FileUpload",
    "Modal.RadioGroup",
    "Modal.CheckboxGroup",
    "Modal.Checkbox",
]);

/** Build one explicit action row; IDs must stay unique across the whole render. */
export const buildRow = (
    root: Node,
    path: string,
    ids: DeclaredIds,
): APIActionRowComponent<APIComponentInMessageActionRow> => {
    const components: APIComponentInMessageActionRow[] = [];
    const children = expand(root.props.children, path, root.depth);

    for (const [childIndex, child] of children.entries()) {
        const childPath = `${path}.children[${childIndex}]`;

        if (typeof child === "object" && modalOnlyControls.has(child.name)) {
            throw new JSXRenderError(
                childPath,
                `A ${child.name} can only appear in a modal Label.`,
            );
        }

        if (
            typeof child !== "object" ||
            (child.name !== "Button" && !selectNames.has(child.name))
        ) {
            throw new JSXRenderError(
                childPath,
                "Expected a Button or select menu.",
            );
        }

        const location = `${childPath}.${child.name}`;
        const node = { ...child, path: location };
        const select = selectNames.has(node.name);
        const control =
            node.name === "StringSelect"
                ? buildStringSelect(node, "message")
                : select
                  ? buildSelect(node, "message")
                  : buildButton(node, true);

        if ("custom_id" in control && control.custom_id !== undefined) {
            declareId(ids, control.custom_id, location);
        }

        components.push(control);
    }

    return {
        type: ComponentType.ActionRow,
        components,
    };
};

/** Render explicit action rows as Discord API data; message row limits stay caller-owned. */
export const renderComponents = (
    view: Child,
): APIActionRowComponent<APIComponentInMessageActionRow>[] => {
    const roots = expand(view, "root");
    const rows: APIActionRowComponent<APIComponentInMessageActionRow>[] = [];
    const ids: DeclaredIds = [];

    for (const [index, root] of roots.entries()) {
        const path = `components[${index}]`;

        if (typeof root !== "object" || root.name !== "ActionRow") {
            throw new JSXRenderError(path, "Expected an explicit ActionRow.");
        }

        const row = buildRow(root, path, ids);

        try {
            validateActionRow(row);
        } catch (cause) {
            throw new JSXRenderError(path, "Component validation failed.", {
                cause,
            });
        }

        rows.push(row);
    }

    return rows;
};
