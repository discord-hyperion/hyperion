import {
    type APIComponentInLabel,
    type APIFileUploadComponent,
    type APILabelComponent,
    type APIModalInteractionResponseCallbackComponent,
    type APIModalInteractionResponseCallbackData,
    type APITextInputComponent,
    ComponentType,
    type FileUploadType,
    TextInputStyle,
} from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import { buildSelect, selectNames } from "./render-select.ts";
import { buildStringSelect } from "./render-string-select.ts";
import { type Child, expand, type Node } from "./runtime.ts";
import { renderTextContent } from "./text.ts";
import { validateModal } from "./validate.ts";

const plain = (node: Node, prop: string, path: string) => {
    const value = node.props[prop];

    if (typeof value !== "string") {
        throw new JSXRenderError(
            `${path}.${prop}`,
            "Expected an explicit plain string.",
        );
    }

    return value;
};

const renderInput = (node: Node, path: string) => {
    const customId = plain(node, "customId", path);
    const style = node.props.style === undefined ? "short" : node.props.style;
    const input: APITextInputComponent = {
        type: ComponentType.TextInput,
        custom_id: customId,
        style: (style === "short"
            ? TextInputStyle.Short
            : style === "paragraph"
              ? TextInputStyle.Paragraph
              : style) as TextInputStyle,
        required: (node.props.required === undefined
            ? true
            : node.props.required) as boolean,
    };

    if (node.props.placeholder !== undefined) {
        input.placeholder = plain(node, "placeholder", path);
    }

    if (node.props.value !== undefined) {
        input.value = plain(node, "value", path);
    }

    if (node.props.minLength !== undefined) {
        input.min_length = node.props.minLength as number;
    }

    if (node.props.maxLength !== undefined) {
        input.max_length = node.props.maxLength as number;
    }

    return { input, customId };
};

const renderFileUpload = (node: Node, path: string) => {
    const customId = plain(node, "customId", path);
    const upload: APIFileUploadComponent = {
        type: ComponentType.FileUpload,
        custom_id: customId,
    };

    if (node.props.minValues !== undefined) {
        upload.min_values = node.props.minValues as number;
    }

    if (node.props.maxValues !== undefined) {
        upload.max_values = node.props.maxValues as number;
    }

    if (node.props.required !== undefined) {
        upload.required = node.props.required as boolean;
    }

    if (node.props.fileTypes !== undefined) {
        upload.file_types = structuredClone(
            node.props.fileTypes,
        ) as FileUploadType[];
    }

    return { upload, customId };
};

const modalControls = "a Modal.TextInput, select menu, or Modal.FileUpload";

/** Build one modal control for its label, returning the control and its custom ID. */
const buildControl = (
    control: Node,
    path: string,
): { component: APIComponentInLabel; customId: string; location: string } => {
    const location = `${path}.${control.name.replace(/^Modal\./, "")}`;
    const node = { ...control, path: location };

    switch (control.name) {
        case "Modal.TextInput": {
            const { input, customId } = renderInput(control, location);

            return { component: input, customId, location };
        }

        case "Modal.FileUpload": {
            const { upload, customId } = renderFileUpload(control, location);

            return { component: upload, customId, location };
        }

        case "StringSelect": {
            const select = buildStringSelect(node, "modal");

            return { component: select, customId: select.custom_id, location };
        }

        default: {
            const select = buildSelect(node, "modal");

            return { component: select, customId: select.custom_id, location };
        }
    }
};

export const renderModal = (
    view: Child,
): APIModalInteractionResponseCallbackData => {
    const roots = expand(view, "root");
    const root = roots[0];

    if (
        roots.length !== 1 ||
        !root ||
        typeof root !== "object" ||
        root.name !== "Modal"
    ) {
        throw new JSXRenderError("root", "Expected exactly one Modal.");
    }

    const customId =
        root.props.customId === undefined
            ? undefined
            : plain(root, "customId", "Modal");
    const title = plain(root, "title", "Modal");
    const components: APIModalInteractionResponseCallbackComponent[] = [];
    const inputs: { customId: string; path: string }[] = [];
    const children = expand(root.props.children, "Modal", root.depth);

    for (const [index, section] of children.entries()) {
        const path = `Modal.children[${index}]`;

        if (typeof section !== "object") {
            throw new JSXRenderError(
                path,
                "Expected a modal label or text display, not bare text.",
            );
        }

        if (section.name === "Modal.TextDisplay") {
            components.push({
                type: ComponentType.TextDisplay,
                content: renderTextContent(
                    section.props.children,
                    `${path}.TextDisplay`,
                    section.depth,
                    { blocks: true },
                ),
            });
            continue;
        }

        if (section.name !== "Modal.Label") {
            throw new JSXRenderError(
                path,
                "Expected a modal label or text display.",
            );
        }

        const controls = expand(
            section.props.children,
            `${path}.Label`,
            section.depth,
        );
        const control = controls[0];

        if (
            controls.length !== 1 ||
            !control ||
            typeof control !== "object" ||
            (control.name !== "Modal.TextInput" &&
                control.name !== "Modal.FileUpload" &&
                !selectNames.has(control.name))
        ) {
            throw new JSXRenderError(
                `${path}.Label`,
                `Expected exactly one modal control: ${modalControls}.`,
            );
        }

        const labelText = plain(section, "text", `${path}.Label`);
        const description =
            section.props.description === undefined
                ? undefined
                : plain(section, "description", `${path}.Label`);
        const built = buildControl(control, `${path}.Label`);
        const duplicate = inputs.find(
            entry => entry.customId === built.customId,
        );

        if (duplicate) {
            throw new JSXRenderError(
                built.location,
                `Duplicate control custom ID; first declared at ${duplicate.path}.`,
            );
        }

        inputs.push({ customId: built.customId, path: built.location });

        const label: APILabelComponent = {
            type: ComponentType.Label,
            label: labelText,
            ...(description === undefined ? {} : { description }),
            component: built.component,
        };

        components.push(label);
    }

    const modal = {
        ...(customId === undefined ? {} : { custom_id: customId }),
        title,
        components,
    } as APIModalInteractionResponseCallbackData;

    try {
        validateModal(modal, false);
    } catch (cause) {
        throw new JSXRenderError("Modal", "Modal validation failed.", {
            cause,
        });
    }

    return modal;
};
