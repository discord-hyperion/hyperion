import {
    type APIActionRowComponent,
    type APIComponentInContainer,
    type APIComponentInMessageActionRow,
    type APIContainerComponent,
    type APIMediaGalleryComponent,
    type APIMediaGalleryItem,
    type APISectionComponent,
    type APISeparatorComponent,
    type APITextDisplayComponent,
    type APIThumbnailComponent,
    ComponentType,
    SeparatorSpacingSize,
} from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import {
    buildButton,
    buildRow,
    type DeclaredIds,
    declareId,
} from "./render-components.ts";
import { type Child, expand, type Node, type Value } from "./runtime.ts";
import { renderTextContent } from "./text.ts";
import { validateLayoutComponent } from "./validate.ts";

const maxComponents = 40;
const maxSectionTexts = 3;
const maxGalleryItems = 10;

export type LayoutComponent =
    | APIContainerComponent
    | APISectionComponent
    | APITextDisplayComponent
    | APIMediaGalleryComponent
    | APISeparatorComponent
    | APIActionRowComponent<APIComponentInMessageActionRow>;

/** A layout message, usable with `ctx.reply()`, `interaction.reply()`, `update()`, and `editReply()`. */
export type LayoutMessage = {
    components: LayoutComponent[];
    flags: readonly ["IsComponentsV2"];
};

type State = { ids: DeclaredIds; count: number };

const count = (state: State, path: string, amount = 1) => {
    state.count += amount;

    if (state.count > maxComponents) {
        throw new JSXRenderError(
            path,
            `Layout messages allow at most ${maxComponents} components, including nested ones.`,
        );
    }
};

const element = (value: Value, path: string): Node => {
    if (typeof value !== "object") {
        throw new JSXRenderError(
            path,
            "Wrap text in a TextDisplay; bare text is not a component.",
        );
    }

    return { ...value, path: `${path}.${value.name}` };
};

const misplaced = (node: Node, allowed: string) => {
    switch (node.name) {
        case "Thumbnail":
            return "A Thumbnail can only be a Section accessory.";
        case "Button":
        case "StringSelect":
        case "UserSelect":
        case "RoleSelect":
        case "MentionableSelect":
        case "ChannelSelect":
            return `A ${node.name} must be inside an ActionRow.`;
        case "Modal.FileUpload":
        case "Modal.RadioGroup":
        case "Modal.CheckboxGroup":
        case "Modal.Checkbox":
            return `A ${node.name} can only appear in a modal Label.`;
        case "Container":
            return "A Container can only appear at the top level, not inside another Container.";
        default:
            return `Expected ${allowed}.`;
    }
};

const mediaFields = (node: Node) => {
    const { url, description, spoiler } = node.props;

    if (typeof url !== "string") {
        throw new JSXRenderError(node.path, "Media requires a string url.");
    }

    return {
        media: { url },
        ...(description === undefined
            ? {}
            : { description: description as string }),
        ...(spoiler === undefined ? {} : { spoiler: spoiler as boolean }),
    };
};

const textDisplay = (node: Node, state: State): APITextDisplayComponent => {
    count(state, node.path);

    return {
        type: ComponentType.TextDisplay,
        content: renderTextContent(node.props.children, node.path, node.depth, {
            blocks: true,
        }),
    };
};

const section = (node: Node, state: State): APISectionComponent => {
    count(state, node.path);

    const texts = expand(node.props.children, node.path, node.depth);

    if (texts.length < 1 || texts.length > maxSectionTexts) {
        throw new JSXRenderError(
            node.path,
            `A Section needs one to ${maxSectionTexts} TextDisplay children.`,
        );
    }

    const components: APITextDisplayComponent[] = [];

    for (const [index, value] of texts.entries()) {
        const child = element(value, `${node.path}.children[${index}]`);

        if (child.name !== "TextDisplay") {
            throw new JSXRenderError(
                child.path,
                "A Section can only contain TextDisplay children; put other content in the accessory.",
            );
        }

        components.push(textDisplay(child, state));
    }

    const accessories = expand(
        node.props.accessory,
        `${node.path}.accessory`,
        node.depth,
    );
    const [value] = accessories;

    if (accessories.length !== 1 || value === undefined) {
        throw new JSXRenderError(
            `${node.path}.accessory`,
            "A Section needs exactly one accessory: a Thumbnail or a Button.",
        );
    }

    const accessory = element(value, `${node.path}.accessory`);
    count(state, accessory.path);

    if (accessory.name === "Thumbnail") {
        const thumbnail: APIThumbnailComponent = {
            type: ComponentType.Thumbnail,
            ...mediaFields(accessory),
        };

        return {
            type: ComponentType.Section,
            components,
            accessory: thumbnail,
        };
    }

    if (accessory.name === "Button") {
        const button = buildButton(accessory, true);

        if ("custom_id" in button && button.custom_id !== undefined) {
            declareId(state.ids, button.custom_id, accessory.path);
        }

        return {
            type: ComponentType.Section,
            components,
            accessory: button,
        };
    }

    throw new JSXRenderError(
        accessory.path,
        "A Section accessory must be a Thumbnail or a Button.",
    );
};

const gallery = (node: Node, state: State): APIMediaGalleryComponent => {
    count(state, node.path);

    const items = expand(node.props.children, node.path, node.depth);

    if (items.length < 1 || items.length > maxGalleryItems) {
        throw new JSXRenderError(
            node.path,
            `A MediaGallery needs one to ${maxGalleryItems} MediaGallery.Item children.`,
        );
    }

    const built: APIMediaGalleryItem[] = [];

    for (const [index, value] of items.entries()) {
        const item = element(value, `${node.path}.children[${index}]`);

        if (item.name !== "MediaGallery.Item") {
            throw new JSXRenderError(
                item.path,
                "A MediaGallery can only contain MediaGallery.Item children.",
            );
        }

        built.push(mediaFields(item));
    }

    return {
        type: ComponentType.MediaGallery,
        items: built,
    };
};

const separator = (node: Node, state: State): APISeparatorComponent => {
    count(state, node.path);

    const { divider, spacing } = node.props;
    const built: APISeparatorComponent = {
        type: ComponentType.Separator,
    };

    if (divider !== undefined) {
        built.divider = divider as boolean;
    }

    if (spacing !== undefined) {
        if (spacing !== "small" && spacing !== "large") {
            throw new JSXRenderError(
                node.path,
                'Separator spacing must be "small" or "large".',
            );
        }

        built.spacing =
            spacing === "small"
                ? SeparatorSpacingSize.Small
                : SeparatorSpacingSize.Large;
    }

    return built;
};

const row = (node: Node, state: State) => {
    const built = buildRow(node, node.path, state.ids);

    count(state, node.path, 1 + built.components.length);

    return built;
};

/** Components allowed inside a Container: everything at the top level except another Container. */
const content = (
    node: Node,
    state: State,
): Exclude<LayoutComponent, APIContainerComponent> | undefined => {
    switch (node.name) {
        case "TextDisplay":
            return textDisplay(node, state);
        case "Section":
            return section(node, state);
        case "MediaGallery":
            return gallery(node, state);
        case "Separator":
            return separator(node, state);
        case "ActionRow":
            return row(node, state);
        default:
            return undefined;
    }
};

const container = (node: Node, state: State): APIContainerComponent => {
    count(state, node.path);

    const { accent, spoiler } = node.props;
    const components: APIComponentInContainer[] = [];

    for (const [index, value] of expand(
        node.props.children,
        node.path,
        node.depth,
    ).entries()) {
        const child = element(value, `${node.path}.children[${index}]`);
        const built = content(child, state);

        if (!built) {
            throw new JSXRenderError(
                child.path,
                misplaced(
                    child,
                    "a TextDisplay, Section, MediaGallery, Separator, or ActionRow",
                ),
            );
        }

        components.push(built);
    }

    return {
        type: ComponentType.Container,
        ...(accent === undefined ? {} : { accent_color: accent as number }),
        ...(spoiler === undefined ? {} : { spoiler: spoiler as boolean }),
        components,
    };
};

/**
 * Render a layout message (Discord's Components V2) as Discord API data. The
 * result carries the flag that enables layout components; pass it to
 * `ctx.reply()`, or spread it into raw `interaction.reply()`, `update()`, or
 * `editReply()`.
 */
export const renderMessage = (view: Child): LayoutMessage => {
    const state: State = { ids: [], count: 0 };
    const components: LayoutComponent[] = [];
    const roots = expand(view, "root");

    if (roots.length === 0) {
        throw new JSXRenderError(
            "root",
            "A layout message needs at least one component.",
        );
    }

    for (const [index, value] of roots.entries()) {
        const node = element(value, `components[${index}]`);
        const built: LayoutComponent | undefined =
            node.name === "Container"
                ? container(node, state)
                : content(node, state);

        if (!built) {
            throw new JSXRenderError(
                node.path,
                misplaced(
                    node,
                    "a Container, TextDisplay, Section, MediaGallery, Separator, or ActionRow",
                ),
            );
        }

        try {
            validateLayoutComponent(built);
        } catch (cause) {
            throw new JSXRenderError(
                node.path,
                "Layout component validation failed.",
                { cause },
            );
        }

        components.push(built);
    }

    return {
        components,
        flags: ["IsComponentsV2"] as const,
    };
};
