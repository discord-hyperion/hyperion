import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Collection } from "discord.js";
import type { Logger } from "pino";
import {
    copyTemplate,
    hasTemplateCustomId,
    type Template,
} from "../components/handler-options.ts";
import { assertPlainDeclaration } from "../util/declaration.ts";
import { discoverModules } from "../util/discover-modules.ts";

type HandlerFolder =
    | "commands"
    | "buttons"
    | "select-menus"
    | "modals"
    | "events";

export const discoverHandlerFiles = async (
    root: string | URL,
    folder: HandlerFolder,
    logger?: Logger,
    includeIndexes = false,
) => {
    const rootPath =
        root instanceof URL ? fileURLToPath(root) : path.resolve(root);
    const directory = path.join(rootPath, "src", folder);
    const name = folder.slice(0, -1).replaceAll("-", " ");

    logger?.debug(
        { event: `${folder}.discover`, directory },
        `Discovering ${name} files`,
    );

    const files = await discoverModules(
        directory,
        () => {
            logger?.debug(
                { event: `${folder}.directory.missing`, directory },
                `Optional ${name} directory does not exist`,
            );
        },
        { includeIndexes },
    );

    return { directory, files };
};

/** The class behind a define function, used only to recognise its handlers. */
type HandlerClass<Instance> = {
    readonly prototype: Instance;
    [Symbol.hasInstance](value: unknown): boolean;
};

/** The handler a module default-exports from `definer`, such as `defineButton()`. */
export const loadHandler = async <Instance>(
    file: string,
    handlerClass: HandlerClass<Instance>,
    definer: string,
    url = pathToFileURL(file),
): Promise<Instance> => {
    const module = await import(url.href);
    const handler: unknown = module.default;

    if (!(handler instanceof handlerClass)) {
        throw new TypeError(`Expected a default export from ${definer}().`);
    }

    return handler as Instance;
};

type ComponentHandler = {
    readonly customId: string;
    readonly template?: Template | undefined;
    readonly params?: { readonly id: string } | undefined;
    run: unknown;
};

export const loadComponentHandlers = async <Instance extends ComponentHandler>(
    registry: Collection<string, Instance>,
    root: string | URL,
    folder: Exclude<HandlerFolder, "commands" | "events">,
    handlerClass: HandlerClass<Instance>,
    definer: string,
    validate: (handler: Instance, data: Record<string, unknown>) => void,
    logger?: Logger,
    routes?: Collection<string, Instance>,
) => {
    const { files } = await discoverHandlerFiles(root, folder, logger);
    const name = folder.slice(0, -1).replaceAll("-", " ");
    const title = `${name[0]?.toUpperCase()}${name.slice(1)}`;
    const event = folder.slice(0, -1);
    const key = folder === "select-menus" ? "selectMenu" : event;
    const handlers = new Collection<string, Instance>();
    const routed = new Collection<string, Instance>();

    for (const file of files) {
        let handler: Instance;

        try {
            handler = await loadHandler(file, handlerClass, definer);

            if (handler.params !== undefined && !routes) {
                throw new TypeError(`${title} handlers do not support params.`);
            }

            if (handler.template !== undefined) {
                assertPlainDeclaration(handler.template, `${title} template`);

                if (
                    handler.params !== undefined &&
                    hasTemplateCustomId(handler.template)
                ) {
                    throw new Error(
                        `${title} params templates must omit customId; the params route supplies it.`,
                    );
                }

                if (handler.params === undefined) {
                    const record = handler.template as Record<string, unknown>;
                    const templateId = record.customId ?? record.custom_id;

                    if (
                        templateId !== undefined &&
                        templateId !== handler.customId
                    ) {
                        throw new Error(
                            `${title} template custom ID must match its handler's custom ID.`,
                        );
                    }
                }

                // Validate the normalized copy callers will receive, with its custom ID set.
                const data = copyTemplate<Record<string, unknown>>(
                    handler.template,
                    handler.customId,
                );

                validate(handler, data);
            }
        } catch (cause) {
            throw new Error(`Failed to load ${name} from "${file}".`, {
                cause,
            });
        }

        if (handler.params !== undefined) {
            if (routed.has(handler.customId)) {
                throw new Error(
                    `Duplicate ${name} route "${handler.customId}" in "${file}".`,
                );
            }

            routed.set(handler.customId, handler);
        } else {
            if (handlers.has(handler.customId)) {
                throw new Error(
                    `Duplicate ${name} custom ID "${handler.customId}" in "${file}".`,
                );
            }

            handlers.set(handler.customId, handler);
        }

        logger?.debug(
            { event: `${event}.loaded`, [key]: handler.customId, source: file },
            `Loaded ${name}`,
        );
    }

    for (const route of routed.keys()) {
        if (handlers.has(route)) {
            throw new Error(
                `${title} route "${route}" collides with a literal custom ID.`,
            );
        }
    }

    registry.clear();
    routes?.clear();

    for (const [customId, handler] of handlers) {
        registry.set(customId, handler);
    }

    for (const [route, handler] of routed) {
        routes?.set(route, handler);
    }

    logger?.info(
        {
            event: `${folder}.loaded`,
            // Params handlers live in `routes`, outside the collection's size.
            count: registry.size + (routes?.size ?? 0),
        },
        `${title} discovery complete`,
    );
};
