import type { APIEmbed, APIEmbedField } from "discord-api-types/v10";
import { JSXRenderError } from "./error.ts";
import { type Child, expand } from "./runtime.ts";
import { renderTextContent } from "./text.ts";
import { validateEmbed } from "./validate.ts";

const checked = <Result>(path: string, operation: () => Result): Result => {
    try {
        return operation();
    } catch (cause) {
        if (cause instanceof JSXRenderError) {
            throw cause;
        }

        throw new JSXRenderError(path, "Embed validation failed.", { cause });
    }
};

const normalizeTimestamp = (value: unknown) => {
    if (
        !(value instanceof Date) &&
        typeof value !== "number" &&
        typeof value !== "string"
    ) {
        throw new TypeError(
            "Embed timestamp must be a Date, number, or ISO string.",
        );
    }

    const date = value instanceof Date ? value : new Date(value);

    if (Number.isNaN(date.getTime())) {
        throw new RangeError("Embed timestamp is not a valid date.");
    }

    return date.toISOString();
};

export const renderEmbed = (view: Child): APIEmbed => {
    const roots = expand(view, "root");
    const root = roots[0];

    if (
        roots.length !== 1 ||
        !root ||
        typeof root !== "object" ||
        root.name !== "Embed"
    ) {
        throw new JSXRenderError("root", "Expected exactly one Embed.");
    }

    const embed: APIEmbed = {};
    const fields: APIEmbedField[] = [];
    const seen = new Set<string>();
    let field = 0;

    if (root.props.color !== undefined) {
        embed.color = root.props.color as number;
    }

    if (root.props.url !== undefined) {
        embed.url = root.props.url as string;
    }

    if (root.props.timestamp !== undefined) {
        embed.timestamp = checked("Embed.timestamp", () =>
            normalizeTimestamp(root.props.timestamp),
        );
    }

    for (const section of expand(root.props.children, "Embed", root.depth)) {
        if (typeof section !== "object") {
            throw new JSXRenderError(
                "Embed",
                "Expected embed sections, not bare text.",
            );
        }

        const path =
            section.name === "Embed.Field"
                ? `Embed.Field[${field++}]`
                : section.name;
        const props = section.props;

        if (!section.name.startsWith("Embed.") || section.name === "Embed") {
            throw new JSXRenderError(path, "Expected an embed section.");
        }

        if (section.name !== "Embed.Field") {
            if (seen.has(section.name)) {
                throw new JSXRenderError(path, "Duplicate singleton section.");
            }

            seen.add(section.name);
        }

        switch (section.name) {
            case "Embed.Title":
                embed.title = renderTextContent(
                    props.children,
                    path,
                    section.depth,
                    { plain: true },
                );
                break;
            case "Embed.Description":
                embed.description = renderTextContent(
                    props.children,
                    path,
                    section.depth,
                    { blocks: true },
                );
                break;
            case "Embed.Field": {
                if (!("name" in props)) {
                    throw new JSXRenderError(
                        `${path}.name`,
                        "Field name is required.",
                    );
                }

                fields.push({
                    name: renderTextContent(
                        props.name,
                        `${path}.name`,
                        section.depth,
                    ),
                    value: renderTextContent(
                        props.children,
                        `${path}.value`,
                        section.depth,
                        { blocks: true },
                    ),
                    ...(props.inline === undefined
                        ? {}
                        : { inline: props.inline as boolean }),
                });
                break;
            }
            case "Embed.Author":
                if (typeof props.name !== "string") {
                    throw new JSXRenderError(
                        `${path}.name`,
                        "Author name must be plain text.",
                    );
                }

                embed.author = {
                    name: props.name,
                    ...(props.url === undefined
                        ? {}
                        : { url: props.url as string }),
                    ...(props.iconURL === undefined
                        ? {}
                        : { icon_url: props.iconURL as string }),
                };
                break;
            case "Embed.Footer":
                if (typeof props.text !== "string") {
                    throw new JSXRenderError(
                        `${path}.text`,
                        "Footer text must be plain text.",
                    );
                }

                embed.footer = {
                    text: props.text,
                    ...(props.iconURL === undefined
                        ? {}
                        : { icon_url: props.iconURL as string }),
                };
                break;
            case "Embed.Image":
                embed.image = { url: props.url as string };
                break;
            case "Embed.Thumbnail":
                embed.thumbnail = { url: props.url as string };
                break;
            default:
                throw new JSXRenderError(path, "Unsupported embed section.");
        }
    }

    if (fields.length > 0) {
        embed.fields = fields;
    }

    checked("Embed", () => validateEmbed(embed));

    return embed;
};
