import type { ResolvedEvent } from "./events.ts";
import type {
    AddButtonRequest,
    AddCommandRequest,
    AddEventRequest,
    AddModalRequest,
    AddSelectMenuRequest,
    BuiltinGuardName,
    CommandOptionTypeName,
    ParsedCommandOption,
    SchemaLibrary,
    SelectMenuKindType,
} from "./parse.ts";
import type { FileExtension } from "./project.ts";

export type RenderedTemplate = {
    readonly content: string;
    readonly placeholders: readonly string[];
};

type ImportSpec = {
    readonly from: string;
    readonly named?: readonly string[];
    readonly namespace?: string;
};

const jsxPragma = [
    "/** @jsxRuntime automatic */",
    "/** @jsxImportSource @hyperion-js/jsx */",
].join("\n");

const optionTypeMembers: Readonly<Record<CommandOptionTypeName, string>> = {
    string: "ApplicationCommandOptionType.String",
    integer: "ApplicationCommandOptionType.Integer",
    number: "ApplicationCommandOptionType.Number",
    boolean: "ApplicationCommandOptionType.Boolean",
    user: "ApplicationCommandOptionType.User",
    channel: "ApplicationCommandOptionType.Channel",
    role: "ApplicationCommandOptionType.Role",
    mentionable: "ApplicationCommandOptionType.Mentionable",
    attachment: "ApplicationCommandOptionType.Attachment",
};

const selectTypeConfig: Readonly<
    Record<
        SelectMenuKindType,
        { readonly member: string; readonly placeholder: string }
    >
> = {
    string: {
        member: "ComponentType.StringSelect",
        placeholder: "Choose an option",
    },
    user: {
        member: "ComponentType.UserSelect",
        placeholder: "Choose a user",
    },
    role: {
        member: "ComponentType.RoleSelect",
        placeholder: "Choose a role",
    },
    mentionable: {
        member: "ComponentType.MentionableSelect",
        placeholder: "Choose a user or role",
    },
    channel: {
        member: "ComponentType.ChannelSelect",
        placeholder: "Choose a channel",
    },
};

const quote = (value: string) => JSON.stringify(value);

const isIdentifier = (value: string) =>
    /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value);

const formatPropertyKey = (key: string) =>
    isIdentifier(key) ? key : quote(key);

const formatPropertyAccess = (objectName: string, key: string) =>
    isIdentifier(key) ? `${objectName}.${key}` : `${objectName}[${quote(key)}]`;

/** Produces a 1-100 character placeholder description accepted by Discord. */
export const placeholderDescription = (subject: string) => {
    const candidate = `Describe ${subject}.`;

    if (candidate.length <= 100) return candidate;

    return `${candidate.slice(0, 99)}.`;
};

const toParamsVarName = (route: string) => {
    const parts = route.split(/[^A-Za-z0-9]+/).filter(Boolean);

    if (parts.length === 0) return "handlerParams";

    const camel = parts
        .map((part, index) => {
            const lower = part.toLowerCase();

            return index === 0
                ? lower
                : `${lower[0]?.toUpperCase() ?? ""}${lower.slice(1)}`;
        })
        .join("");

    if (!camel || /^\d/.test(camel)) {
        return "handlerParams";
    }

    return `${camel}Params`;
};

const sortNames = (names: readonly string[]) =>
    [...new Set(names)].sort(
        (left, right) =>
            left.toLowerCase().localeCompare(right.toLowerCase()) ||
            left.localeCompare(right),
    );

const formatImportLine = (spec: ImportSpec) => {
    if (spec.namespace) {
        return `import * as ${spec.namespace} from ${quote(spec.from)};`;
    }

    const names = sortNames(spec.named ?? []);
    const single = `import { ${names.join(", ")} } from ${quote(spec.from)};`;

    if (single.length <= 80) return single;

    const body = names.map(name => `    ${name},`).join("\n");

    return `import {\n${body}\n} from ${quote(spec.from)};`;
};

const formatImports = (specs: readonly ImportSpec[]) =>
    [...specs]
        .sort((left, right) => left.from.localeCompare(right.from))
        .map(formatImportLine)
        .join("\n");

const withHeader = (
    extension: FileExtension,
    imports: readonly ImportSpec[],
    body: string,
) => {
    const prefix = extension === "jsx" ? `${jsxPragma}\n\n` : "";

    return `${prefix}${formatImports(imports)}\n\n${body}\n`;
};

const schemaImportSpec = (library: SchemaLibrary): ImportSpec => {
    if (library === "valibot") {
        return { from: "valibot", namespace: "v" };
    }

    if (library === "zod") {
        return { from: "zod", named: ["z"] };
    }

    return { from: "arktype", named: ["type"] };
};

const renderSchemaExpression = (
    library: SchemaLibrary,
    keys: readonly string[],
) => {
    if (library === "valibot") {
        const fields = keys
            .map(key => `        ${formatPropertyKey(key)}: v.string(),`)
            .join("\n");

        return `v.object({\n${fields}\n    })`;
    }

    if (library === "zod") {
        const fields = keys
            .map(key => `        ${formatPropertyKey(key)}: z.string(),`)
            .join("\n");

        return `z.object({\n${fields}\n    })`;
    }

    const fields = keys
        .map(key => `        ${formatPropertyKey(key)}: "string",`)
        .join("\n");

    return `type({\n${fields}\n    })`;
};

const renderParamsBlock = (
    varName: string,
    route: string,
    keys: readonly string[],
    library: SchemaLibrary,
) => {
    const keysLiteral = `[${keys.map(quote).join(", ")}]`;
    const schemaExpr = renderSchemaExpression(library, keys);

    return [
        `export const ${varName} = defineParams({`,
        `    id: ${quote(route)},`,
        `    keys: ${keysLiteral},`,
        `    schema: ${schemaExpr},`,
        "});",
    ].join("\n");
};

const renderResponseAndGuardProps = (options: {
    readonly defer: false | true | "update";
    readonly isPublic: boolean;
    readonly guards: readonly BuiltinGuardName[];
}) => {
    const lines: string[] = [];

    if (options.defer === true) {
        lines.push("    defer: true,");
    } else if (options.defer === "update") {
        lines.push('    defer: "update",');
    }

    if (options.isPublic) {
        lines.push("    ephemeral: false,");
    }

    if (options.guards.length > 0) {
        lines.push(`    guards: [${options.guards.join(", ")}],`);
    }

    return lines;
};

const renderParamsRunBody = (
    keys: readonly string[],
    fallbackLabel: string,
) => {
    const firstKey = keys[0];
    const detail = firstKey
        ? `\`${fallbackLabel}: \${${formatPropertyAccess("params", firstKey)}}\``
        : quote(`${fallbackLabel}.`);

    return [
        "    run: async ctx => {",
        "        const [issues, params] = ctx.params;",
        "",
        "        if (issues) {",
        '            await ctx.reply("This interaction is out of date.");',
        "",
        "            return;",
        "        }",
        "",
        "        await ctx.reply({",
        `            content: ${detail},`,
        "            allowedMentions: { parse: [] },",
        "        });",
        "    },",
    ].join("\n");
};

const renderAutocompleteHandler = (options: readonly ParsedCommandOption[]) => {
    const focused = options.filter(option => option.autocomplete);

    if (focused.length === 0) return undefined;

    if (focused.length === 1 && focused[0]) {
        return [
            "    autocomplete: async ctx => {",
            `        if (ctx.focused.name !== ${quote(focused[0].name)}) return;`,
            "",
            "        await ctx.interaction.respond([]);",
            "    },",
        ].join("\n");
    }

    const cases = focused
        .map(option =>
            [
                `            case ${quote(option.name)}:`,
                "                await ctx.interaction.respond([]);",
                "                break;",
            ].join("\n"),
        )
        .join("\n");

    return [
        "    autocomplete: async ctx => {",
        "        switch (ctx.focused.name) {",
        cases,
        "        }",
        "    },",
    ].join("\n");
};

/** Renders a parent command `index` definition (`defineParentCommand`). */
export const renderParentCommandTemplate = (
    parentName: string,
    extension: "ts" | "js",
): RenderedTemplate => {
    const description = placeholderDescription(`/${parentName}`);
    const body = [
        "export default defineParentCommand({",
        "    data: {",
        `        description: ${quote(description)},`,
        "    },",
        "});",
    ].join("\n");

    return {
        content: withHeader(
            extension,
            [{ from: "@hyperion-js/core", named: ["defineParentCommand"] }],
            body,
        ),
        placeholders: [`parent description (${quote(description)})`],
    };
};

/** Renders a subcommand group `index` definition (`defineSubcommandGroup`). */
export const renderSubcommandGroupTemplate = (
    parentName: string,
    groupName: string,
    extension: "ts" | "js",
): RenderedTemplate => {
    const description = placeholderDescription(`/${parentName} ${groupName}`);
    const body = [
        "export default defineSubcommandGroup({",
        "    data: {",
        `        description: ${quote(description)},`,
        "    },",
        "});",
    ].join("\n");

    return {
        content: withHeader(
            extension,
            [{ from: "@hyperion-js/core", named: ["defineSubcommandGroup"] }],
            body,
        ),
        placeholders: [`group description (${quote(description)})`],
    };
};

/** Renders a standalone command, subcommand, or context-menu command file. */
export const renderCommandTemplate = (
    request: AddCommandRequest,
    parts: readonly string[],
    extension: FileExtension,
): RenderedTemplate => {
    const placeholders: string[] = [];

    if (request.commandType !== "chat") {
        const typeMember =
            request.commandType === "user"
                ? "ApplicationCommandType.User"
                : "ApplicationCommandType.Message";
        const imports: ImportSpec[] = [
            {
                from: "@hyperion-js/core",
                named: ["defineCommand", ...request.guards],
            },
            { from: "discord.js", named: ["ApplicationCommandType"] },
        ];
        const runLines =
            request.commandType === "user"
                ? [
                      "    run: async ctx => {",
                      "        const user = ctx.interaction.targetUser;",
                      "",
                      "        await ctx.reply({",
                      `            content: \`Selected user: \${"$"}{user.username}.\`,`,
                      "            allowedMentions: { parse: [] },",
                      "        });",
                      "    },",
                  ]
                : [
                      "    run: async ctx => {",
                      "        const message = ctx.interaction.targetMessage;",
                      "",
                      "        await ctx.reply({",
                      `            content: \`Selected message \${"$"}{message.id}.\`,`,
                      "            allowedMentions: { parse: [] },",
                      "        });",
                      "    },",
                  ];
        const lines = [
            "export default defineCommand({",
            "    data: {",
            `        type: ${typeMember},`,
            `        name: ${quote(request.name)},`,
            "    },",
            ...renderResponseAndGuardProps({
                defer: request.defer,
                isPublic: request.isPublic,
                guards: request.guards,
            }),
            ...runLines,
            "});",
        ];

        placeholders.push("run() handler body");

        return {
            content: withHeader(extension, imports, lines.join("\n")),
            placeholders,
        };
    }

    const isSubcommand = parts.length > 1;
    const definer = isSubcommand ? "defineSubcommand" : "defineCommand";
    const leafName = parts.at(-1) ?? request.name;
    const invocation = `/${parts.join(" ")}`;
    const description =
        request.description ?? placeholderDescription(invocation);

    if (request.description === undefined) {
        placeholders.push(
            `${isSubcommand ? "subcommand" : "command"} description (${quote(description)})`,
        );
    }

    const imports: ImportSpec[] = [
        { from: "@hyperion-js/core", named: [definer, ...request.guards] },
    ];

    if (request.options.length > 0) {
        imports.push({
            from: "discord.js",
            named: ["ApplicationCommandOptionType"],
        });
    }

    const dataLines = [
        "    data: {",
        `        name: ${quote(leafName)},`,
        `        description: ${quote(description)},`,
    ];

    if (request.options.length > 0) {
        dataLines.push("        options: [");

        for (const option of request.options) {
            const optionDescription = placeholderDescription(option.name);
            placeholders.push(
                `option ${quote(option.name)} description (${quote(optionDescription)})`,
            );
            dataLines.push("            {");
            dataLines.push(
                `                type: ${optionTypeMembers[option.type]},`,
            );
            dataLines.push(`                name: ${quote(option.name)},`);
            dataLines.push(
                `                description: ${quote(optionDescription)},`,
            );

            if (option.required) {
                dataLines.push("                required: true,");
            }

            if (option.autocomplete) {
                dataLines.push("                autocomplete: true,");
            }

            dataLines.push("            },");
        }

        dataLines.push("        ],");
    }

    dataLines.push("    },");

    const autocompleteBlock = renderAutocompleteHandler(request.options);

    if (autocompleteBlock) {
        placeholders.push("autocomplete suggestions");
    }

    placeholders.push("run() handler body");

    const replyMessage = `${invocation} is not implemented yet.`;
    const lines = [
        `export default ${definer}({`,
        ...dataLines,
        ...renderResponseAndGuardProps({
            defer: request.defer,
            isPublic: request.isPublic,
            guards: request.guards,
        }),
        ...(autocompleteBlock ? [autocompleteBlock] : []),
        "    run: async ctx => {",
        `        await ctx.reply(${quote(replyMessage)});`,
        "    },",
        "});",
    ];

    return {
        content: withHeader(extension, imports, lines.join("\n")),
        placeholders,
    };
};

/** Renders a button handler (`defineButton`), with or without `defineParams`. */
export const renderButtonTemplate = (
    request: AddButtonRequest,
    extension: FileExtension,
    schemaLibrary?: SchemaLibrary,
): RenderedTemplate => {
    const placeholders: string[] = [];
    const label = "Click me";
    const coreImports: string[] = ["defineButton", ...request.guards];
    const imports: ImportSpec[] = [
        { from: "discord.js", named: ["ButtonStyle", "ComponentType"] },
    ];
    const blocks: string[] = [];
    let paramsVarName: string | undefined;

    if (request.params && schemaLibrary) {
        coreImports.push("defineParams");
        imports.push(schemaImportSpec(schemaLibrary));
        paramsVarName = toParamsVarName(request.name);
        blocks.push(
            renderParamsBlock(
                paramsVarName,
                request.name,
                request.params,
                schemaLibrary,
            ),
        );
        placeholders.push(
            `params schema fields (${request.params.join(", ")})`,
        );
    }

    imports.unshift({ from: "@hyperion-js/core", named: coreImports });
    placeholders.push(`button label (${quote(label)})`);
    placeholders.push("run() handler body");

    const dataLines = [
        "    data: {",
        "        type: ComponentType.Button,",
        "        style: ButtonStyle.Primary,",
        ...(paramsVarName === undefined
            ? [`        customId: ${quote(request.name)},`]
            : []),
        `        label: ${quote(label)},`,
        "    },",
    ];
    const runBlock = request.params
        ? renderParamsRunBody(request.params, "Button clicked")
        : [
              "    run: async ctx => {",
              '        await ctx.reply("Button clicked.");',
              "    },",
          ].join("\n");
    const handlerLines = [
        "export default defineButton({",
        ...(paramsVarName !== undefined
            ? [`    params: ${paramsVarName},`]
            : []),
        ...dataLines,
        ...renderResponseAndGuardProps({
            defer: request.defer,
            isPublic: request.isPublic,
            guards: request.guards,
        }),
        runBlock,
        "});",
    ];

    blocks.push(handlerLines.join("\n"));

    return {
        content: withHeader(extension, imports, blocks.join("\n\n")),
        placeholders,
    };
};

/** Renders a select-menu handler (`defineSelectMenu`), with or without `defineParams`. */
export const renderSelectMenuTemplate = (
    request: AddSelectMenuRequest,
    extension: FileExtension,
    schemaLibrary?: SchemaLibrary,
): RenderedTemplate => {
    const placeholders: string[] = [];
    const config = selectTypeConfig[request.selectType];
    const coreImports: string[] = ["defineSelectMenu", ...request.guards];
    const imports: ImportSpec[] = [
        { from: "discord.js", named: ["ComponentType"] },
    ];
    const blocks: string[] = [];
    let paramsVarName: string | undefined;

    if (request.params && schemaLibrary) {
        coreImports.push("defineParams");
        imports.push(schemaImportSpec(schemaLibrary));
        paramsVarName = toParamsVarName(request.name);
        blocks.push(
            renderParamsBlock(
                paramsVarName,
                request.name,
                request.params,
                schemaLibrary,
            ),
        );
        placeholders.push(
            `params schema fields (${request.params.join(", ")})`,
        );
    }

    imports.unshift({ from: "@hyperion-js/core", named: coreImports });
    placeholders.push(`select placeholder (${quote(config.placeholder)})`);

    const dataLines = [
        "    data: {",
        `        type: ${config.member},`,
        ...(paramsVarName === undefined
            ? [`        customId: ${quote(request.name)},`]
            : []),
        `        placeholder: ${quote(config.placeholder)},`,
    ];

    if (request.selectType === "string") {
        dataLines.push(
            "        options: [",
            '            { label: "Option 1", value: "option-1" },',
            '            { label: "Option 2", value: "option-2" },',
            "        ],",
        );
        placeholders.push('select options ("Option 1", "Option 2")');
    }

    dataLines.push("    },");
    placeholders.push("run() handler body");

    const runBlock = request.params
        ? renderParamsRunBody(request.params, "Selection received")
        : [
              "    run: async ctx => {",
              '        await ctx.reply("Selection received.");',
              "    },",
          ].join("\n");
    const handlerLines = [
        "export default defineSelectMenu({",
        ...(paramsVarName !== undefined
            ? [`    params: ${paramsVarName},`]
            : []),
        ...dataLines,
        ...renderResponseAndGuardProps({
            defer: request.defer,
            isPublic: request.isPublic,
            guards: request.guards,
        }),
        runBlock,
        "});",
    ];

    blocks.push(handlerLines.join("\n"));

    return {
        content: withHeader(extension, imports, blocks.join("\n\n")),
        placeholders,
    };
};

/** Renders a modal handler (`defineModal`) with one labelled short text input. */
export const renderModalTemplate = (
    request: AddModalRequest,
    extension: FileExtension,
    schemaLibrary?: SchemaLibrary,
): RenderedTemplate => {
    const placeholders: string[] = [];
    const title = "Submit form";
    const inputLabel = "Input";
    const inputCustomId = "value";
    const coreImports: string[] = ["defineModal", ...request.guards];
    const imports: ImportSpec[] = [
        { from: "discord.js", named: ["ComponentType", "TextInputStyle"] },
    ];
    const blocks: string[] = [];
    let paramsVarName: string | undefined;

    if (request.params && schemaLibrary) {
        coreImports.push("defineParams");
        imports.push(schemaImportSpec(schemaLibrary));
        paramsVarName = toParamsVarName(request.name);
        blocks.push(
            renderParamsBlock(
                paramsVarName,
                request.name,
                request.params,
                schemaLibrary,
            ),
        );
        placeholders.push(
            `params schema fields (${request.params.join(", ")})`,
        );
    }

    imports.unshift({ from: "@hyperion-js/core", named: coreImports });
    placeholders.push(`modal title (${quote(title)})`);
    placeholders.push(
        `modal text input label (${quote(inputLabel)}) and customId (${quote(inputCustomId)})`,
    );
    placeholders.push("run() handler body");

    const dataLines = [
        "    data: {",
        ...(paramsVarName === undefined
            ? [`        customId: ${quote(request.name)},`]
            : []),
        `        title: ${quote(title)},`,
        "        components: [",
        "            {",
        "                type: ComponentType.Label,",
        `                label: ${quote(inputLabel)},`,
        "                component: {",
        "                    type: ComponentType.TextInput,",
        `                    customId: ${quote(inputCustomId)},`,
        "                    style: TextInputStyle.Short,",
        "                    required: true,",
        "                },",
        "            },",
        "        ],",
        "    },",
    ];
    const runBlock = request.params
        ? renderParamsRunBody(request.params, "Modal submitted")
        : [
              "    run: async ctx => {",
              '        await ctx.reply("Modal submitted.");',
              "    },",
          ].join("\n");
    const handlerLines = [
        "export default defineModal({",
        ...(paramsVarName !== undefined
            ? [`    params: ${paramsVarName},`]
            : []),
        ...dataLines,
        ...renderResponseAndGuardProps({
            defer: request.defer,
            isPublic: request.isPublic,
            guards: request.guards,
        }),
        runBlock,
        "});",
    ];

    blocks.push(handlerLines.join("\n"));

    return {
        content: withHeader(extension, imports, blocks.join("\n\n")),
        placeholders,
    };
};

/** Renders a client event handler (`defineEvent`). */
export const renderEventTemplate = (
    request: AddEventRequest,
    event: ResolvedEvent,
    extension: FileExtension,
): RenderedTemplate => {
    const imports: ImportSpec[] = [
        { from: "@hyperion-js/core", named: ["defineEvent"] },
        { from: "discord.js", named: ["Events"] },
    ];
    const lines = [
        "export default defineEvent({",
        `    event: Events.${event.enumKey},`,
        ...(request.once ? ["    once: true,"] : []),
        "    run: async ctx => {",
        `        ctx.logger.debug(${quote(`Handled ${event.value} event`)});`,
        "    },",
        "});",
    ];

    return {
        content: withHeader(extension, imports, lines.join("\n")),
        placeholders: ["run() handler body"],
    };
};
