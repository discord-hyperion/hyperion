import {
    assertPlainDeclaration,
    normalizeComponentTemplate,
} from "../util/declaration.ts";
import type { ParamsDefinition } from "./custom-id-params.ts";

const maxCustomIdLength = 100;

/** A plain discord.js or Discord API data object a handler offers as its template. */
export type Template = object;

const readCustomId = (template: Template | undefined) => {
    if (!template) return undefined;

    const record = template as Record<string, unknown>;
    const camel = record.customId;
    const snake = record.custom_id;

    if (camel !== undefined && snake !== undefined) {
        throw new TypeError(
            "Templates cannot set both customId and custom_id.",
        );
    }

    const id = camel ?? snake;

    return id === "" ? undefined : id;
};

export const hasTemplateCustomId = (template: Template) => {
    const record = template as Record<string, unknown>;

    return record.customId !== undefined || record.custom_id !== undefined;
};

/**
 * The exact custom ID, the route for a params handler, or the template's custom
 * ID when the handler gives neither. Params templates must omit their custom ID.
 */
export const handlerCustomId = (
    kind: string,
    customId: unknown,
    params: ParamsDefinition | undefined,
    template: Template | undefined,
) => {
    if (customId !== undefined && params !== undefined) {
        throw new TypeError(
            `${kind} handlers accept either a customId or params, not both.`,
        );
    }

    if (customId !== undefined && template !== undefined) {
        throw new TypeError(
            `${kind} handlers with a template take its custom ID; remove customId.`,
        );
    }

    if (template !== undefined) {
        assertPlainDeclaration(template, `${kind} template`);
    }

    if (params !== undefined && template !== undefined) {
        if (hasTemplateCustomId(template)) {
            throw new TypeError(
                `${kind} params templates must omit customId; the params route supplies it.`,
            );
        }
    }

    const id = params?.id ?? customId ?? readCustomId(template);

    if (typeof id !== "string" || id === "") {
        throw new TypeError(
            `${kind} handlers require a customId, params, or a template with a custom ID.`,
        );
    }

    if (id.length > maxCustomIdLength) {
        throw new RangeError(
            `${kind} custom IDs must not exceed ${maxCustomIdLength} characters.`,
        );
    }

    return id;
};

/** A fresh normalized Discord API copy of a template with its custom ID set. */
export const copyTemplate = <Result>(
    template: Template,
    customId: string,
): Result =>
    normalizeComponentTemplate<Result>(
        template as Record<string, unknown>,
        customId,
    );
