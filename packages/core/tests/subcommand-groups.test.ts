import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { type TestContext, test } from "node:test";
import {
    ApplicationCommandOptionType,
    ApplicationCommandType,
    Collection,
    DiscordAPIError,
    MessageFlags,
    REST,
} from "discord.js";
import {
    createAutocompleteInteraction,
    createChatInputInteraction,
} from "../../../tests/fixtures/interactions.ts";
import {
    CommandRegistry,
    defineSubcommand,
    defineSubcommandGroup,
    HyperionClient,
    InteractionDispatcher,
    type SubcommandGroupData,
} from "../src/index.ts";
import { parseCommandPath } from "../src/registries/parse-command-path.ts";
import { createTempRoot } from "./support/temp-root.ts";

const library = new URL("../src/index.ts", import.meta.url).href;
const discord = import.meta.resolve("discord.js");
const imports = `import { defineCommand, defineParentCommand, defineSubcommand, defineSubcommandGroup, defineGuard } from ${JSON.stringify(library)};
import { ApplicationCommandOptionType, ApplicationCommandType } from ${JSON.stringify(discord)};`;
const parentSource = (guards = "") => `${imports}
export default defineParentCommand({ command: { description: "Tickets" }, ${guards} });`;
const groupSource = (extra = "", guards = "", tail = "") => `${imports}
const group = defineSubcommandGroup({ command: { description: "Settings"${extra ? `, ${extra}` : ""} }, ${guards} });
${tail}
export default group;`;
const leafSource = (name = "view", guards = "", methods = "") => `${imports}
export default defineSubcommand({
    command: { name: ${JSON.stringify(name)}, description: "Action" }, ${guards}
    async run(ctx) { ctx.interaction.events?.push("handler"); await ctx.interaction.reply("done"); },
    ${methods}
});`;
const manualChild =
    'options: [{ type: ApplicationCommandOptionType.Subcommand, name: "manual", description: "Manual" }]';
const credentials = { applicationId: "123", token: "fake-token" };

const fixture = async (t: TestContext) => {
    const root = await createTempRoot(t, "hyperion-groups-");
    const add = async (file: string, source: string) => {
        const filename = path.join(root, "src", "commands", file);
        await mkdir(path.dirname(filename), { recursive: true });
        await writeFile(filename, source);

        return filename;
    };
    const parentFile = await add("(public)/[ticket]/index.mjs", parentSource());

    const groupFile = await add(
        "(public)/[ticket]/{settings}/index.mjs",
        groupSource(),
    );

    const leafFile = await add(
        "(public)/[ticket]/{settings}/view.mjs",
        leafSource(),
    );

    return { root, add, parentFile, groupFile, leafFile };
};

const createGroup = (
    command: SubcommandGroupData = { description: "Settings" },
) => defineSubcommandGroup({ command });

test("group definitions retain plain declarations without an executable handler", () => {
    const command: SubcommandGroupData = { description: "Settings" };
    const group = createGroup(command);
    assert.equal(group.command, command);
    assert.equal("run" in group, false);
    assert.deepEqual(group.guards, []);
    assert.ok(Object.isFrozen(group.guards));
    assert.throws(() =>
        createGroup({
            description: "Settings",
            options: [
                {
                    type: ApplicationCommandOptionType.Subcommand,
                    name: "manual",
                    description: "Manual",
                },
            ],
        } as unknown as SubcommandGroupData),
    );
    for (const wrong of [
        { type: ApplicationCommandOptionType.Subcommand, description: "Sub" },
        { type: ApplicationCommandType.User, name: "Inspect" },
        { options: [], toJSON: () => ({ description: "Settings" }) },
        new Map(),
    ]) {
        assert.throws(
            () => createGroup(wrong as unknown as SubcommandGroupData),
            TypeError,
        );
    }
});

test("compose preserves metadata and localizations in a fresh option payload each time", () => {
    const command: SubcommandGroupData = {
        description: "Manage settings",
        nameLocalizations: { "en-US": "settings", fr: "parametres" },
        descriptionLocalizations: {
            "en-US": "Manage settings",
            fr: "Gerer les parametres",
        },
    };
    const group = createGroup(command);
    const createLeaf = (name: string) =>
        defineSubcommand({
            command: { name, description: "Action" },
            run: async () => {},
        });
    const view = createLeaf("view");
    const update = createLeaf("update");
    const children = Object.freeze([view, update]);
    const first = group.compose("settings", children);
    const second = group.compose("settings", children);
    assert.notEqual(first, second);
    assert.deepEqual(first, {
        type: ApplicationCommandOptionType.SubcommandGroup,
        name: "settings",
        description: "Manage settings",
        nameLocalizations: { "en-US": "settings", fr: "parametres" },
        descriptionLocalizations: {
            "en-US": "Manage settings",
            fr: "Gerer les parametres",
        },
        options: [
            {
                type: ApplicationCommandOptionType.Subcommand,
                name: "view",
                description: "Action",
            },
            {
                type: ApplicationCommandOptionType.Subcommand,
                name: "update",
                description: "Action",
            },
        ],
    });
    assert.deepEqual(second, first);
    assert.deepEqual(group.compose("settings", [update]).options, [
        {
            type: ApplicationCommandOptionType.Subcommand,
            name: "update",
            description: "Action",
        },
    ]);
    assert.equal("options" in command, false);
    assert.equal(command.name, undefined);
    assert.throws(() => group.compose("settings", []));
    (command as { name?: string }).name = "other";
    assert.throws(() => group.compose("settings", children));
    assert.equal("options" in command, false);
});

for (const field of ["nameLocalizations", "descriptionLocalizations"]) {
    for (const localizations of [
        { "en-US": 123 },
        { "not-a-locale": "settings" },
    ]) {
        test(`eager validation rejects malformed ${field}: ${JSON.stringify(localizations)}`, async t => {
            const { root, add } = await fixture(t);

            const source = await add(
                "[ticket]/{invalid}/index.mjs",
                groupSource(`${field}: ${JSON.stringify(localizations)}`),
            );

            await add("[ticket]/{invalid}/view.mjs", leafSource());
            const registry = new CommandRegistry();
            t.mock.method(REST.prototype, "get", async () => []);
            const put = t.mock.method(REST.prototype, "put", async () => []);

            await assert.rejects(registry.load(root), error => {
                assert.ok(error instanceof Error);
                assert.ok(error.cause instanceof Error);
                assert.ok(error.message.includes(source));

                return true;
            });

            assert.equal(put.mock.callCount(), 0);
        });
    }
}

test("only a direct group index is a group definition", () => {
    assert.deepEqual(
        parseCommandPath("(public)/[ticket]/{settings}/index.mjs"),
        {
            categories: ["public"],
            moduleName: "index",
            parent: "ticket",
            group: "settings",
            groupDefinition: true,
        },
    );
    assert.throws(() =>
        parseCommandPath("[ticket]/{settings}/(helpers)/index.mjs"),
    );
});

test("categories merge logical groups while direct and grouped leaves retain separate identities", async t => {
    const { root, add } = await fixture(t);
    await add("(staff)/[ticket]/{settings}/update.mjs", leafSource("update"));
    await add("[ticket]/{archive}/index.mjs", groupSource());
    await add("[ticket]/{archive}/view.mjs", leafSource());
    await add("[ticket]/view.mjs", leafSource());
    await add("[other]/index.mjs", parentSource());
    await add("[other]/{settings}/index.mjs", groupSource());
    await add("[other]/{settings}/view.mjs", leafSource());

    await add(
        "[ticket]/{settings}/(helpers)/index.mjs",
        'throw new Error("Ignored barrel");',
    );

    const registry = new CommandRegistry();
    await registry.load(root);

    assert.ok(registry.groups instanceof Collection);
    assert.equal(registry.groups.size, 3);
    assert.equal(
        CommandRegistry.groupKey("ticket", "settings"),
        "ticket settings",
    );
    assert.equal(
        CommandRegistry.subcommandKey("ticket", "view"),
        "ticket view",
    );
    assert.equal(
        CommandRegistry.subcommandKey("ticket", "view", "settings"),
        "ticket settings view",
    );
    const group = registry.resolveGroup("ticket", "settings");
    assert.equal(typeof group?.compose, "function");
    assert.equal(
        registry.groups.get(CommandRegistry.groupKey("ticket", "settings")),
        group,
    );
    assert.notEqual(registry.resolveGroup("other", "settings"), group);
    assert.equal(registry.resolveGroup("ticket", "missing"), undefined);
    assert.equal(registry.resolve("ticket"), undefined);
    assert.equal(registry.size, 5);
    const grouped = registry.resolveSubcommand("ticket", "view", "settings");
    assert.ok(grouped);
    assert.equal(registry.get("ticket settings view"), grouped);
    assert.equal(
        registry.resolve(
            "ticket",
            ApplicationCommandType.ChatInput,
            "view",
            "settings",
        ),
        grouped,
    );
    assert.notEqual(grouped, registry.resolveSubcommand("ticket", "view"));
    assert.notEqual(
        grouped,
        registry.resolveSubcommand("ticket", "view", "archive"),
    );
    assert.ok(registry.resolveSubcommand("ticket", "update", "settings"));
    assert.equal(
        registry.resolveSubcommand("ticket", "view", "missing"),
        undefined,
    );
});

for (const scenario of [
    "missing",
    "empty",
    "duplicate",
    "name",
    "manual",
    "after-super",
    "duplicate-leaf",
    "collision",
    "nested",
    "context-menu",
    "misplaced-definition",
    "missing-parent",
] as const) {
    test(`invalid ${scenario} group preserves parent, group, and executable collections`, async t => {
        const { root, add } = await fixture(t);
        const registry = new CommandRegistry();
        await registry.load(root);
        const parents = registry.parents;
        const groups = registry.groups;
        const parent = registry.parents.get("ticket");
        const group = registry.resolveGroup("ticket", "settings");
        const leaf = registry.resolveSubcommand("ticket", "view", "settings");
        switch (scenario) {
            case "missing":
                await add("[ticket]/{missing}/view.mjs", leafSource());
                break;
            case "empty":
                await add("[ticket]/{empty}/index.mjs", groupSource());
                break;
            case "duplicate":
                await add(
                    "(staff)/[ticket]/{settings}/index.mjs",
                    groupSource(),
                );

                break;
            case "name":
                await add(
                    "[ticket]/{wrong}/index.mjs",
                    groupSource('name: "different"'),
                );

                await add("[ticket]/{wrong}/view.mjs", leafSource());
                break;
            case "manual":
                await add(
                    "[ticket]/{manual}/index.mjs",
                    groupSource(manualChild),
                );

                break;
            case "after-super":
                await add(
                    "[ticket]/{manual}/index.mjs",
                    groupSource(
                        "",
                        "",
                        'group.command.options = [{ type: ApplicationCommandOptionType.Subcommand, name: "manual", description: "Manual" }];',
                    ),
                );

                await add("[ticket]/{manual}/view.mjs", leafSource());
                break;
            case "duplicate-leaf":
                await add(
                    "(staff)/[ticket]/{settings}/duplicate.mjs",
                    leafSource(),
                );

                break;
            case "collision":
                await add("[ticket]/settings.mjs", leafSource("settings"));
                break;
            case "nested":
                await add(
                    "[ticket]/{settings}/{nested}/view.mjs",
                    leafSource(),
                );

                break;
            case "context-menu":
                await add(
                    "[ticket]/{settings}/inspect.mjs",
                    `${imports} export default defineCommand({ command: { type: ApplicationCommandType.User, name: "Inspect" }, async run() {} });`,
                );

                break;
            case "misplaced-definition":
                await add("[ticket]/{settings}/group.mjs", groupSource());
                break;
            case "missing-parent":
                await add("[orphan]/{settings}/index.mjs", groupSource());
                await add("[orphan]/{settings}/view.mjs", leafSource());
                break;
        }

        await assert.rejects(registry.load(root), error => {
            assert.ok(error instanceof Error);
            assert.match(error.message, /\.mjs/);

            return true;
        });

        assert.equal(registry.parents, parents);
        assert.equal(registry.groups, groups);
        assert.equal(registry.parents.get("ticket"), parent);
        assert.equal(registry.resolveGroup("ticket", "settings"), group);
        assert.equal(
            registry.resolveSubcommand("ticket", "view", "settings"),
            leaf,
        );
        assert.equal(registry.parents.size, 1);
        assert.equal(registry.groups.size, 1);
        assert.equal(registry.size, 1);
    });
}

test("successful reload replaces parents, groups, and leaves together", async t => {
    const first = await fixture(t);
    const second = await fixture(t);
    await second.add("[ticket]/{archive}/index.mjs", groupSource());
    await second.add("[ticket]/{archive}/view.mjs", leafSource());
    const registry = new CommandRegistry();
    await registry.load(second.root);
    const parent = registry.parents.get("ticket");
    const group = registry.resolveGroup("ticket", "settings");
    const leaf = registry.resolveSubcommand("ticket", "view", "settings");
    await registry.load(first.root);
    assert.notEqual(registry.parents.get("ticket"), parent);
    assert.notEqual(registry.resolveGroup("ticket", "settings"), group);
    assert.notEqual(
        registry.resolveSubcommand("ticket", "view", "settings"),
        leaf,
    );
    assert.equal(registry.resolveGroup("ticket", "archive"), undefined);
    assert.equal(
        registry.resolveSubcommand("ticket", "view", "archive"),
        undefined,
    );
});

test("registration composes fresh groups with metadata and never accumulates children", async t => {
    const { root, add } = await fixture(t);
    await add("[ticket]/close.mjs", leafSource("close"));

    await add(
        "[ticket]/{localized}/index.mjs",
        groupSource(
            'nameLocalizations: { "en-US": "localized" }, descriptionLocalizations: { "en-US": "Settings" }',
        ),
    );

    await add(
        "[ticket]/{localized}/search.mjs",
        leafSource("search").replace(
            'description: "Action"',
            'description: "Action", options: [{ type: ApplicationCommandOptionType.String, name: "query", description: "Query", autocomplete: true }]',
        ),
    );

    const registry = new CommandRegistry();
    await registry.load(root);
    const group = registry.resolveGroup("ticket", "localized");
    assert.ok(group);
    const bodies: unknown[] = [];
    t.mock.method(REST.prototype, "get", async () => []);
    t.mock.method(
        REST.prototype,
        "put",
        async (_route: unknown, options: { body: unknown }) => {
            bodies.push(options.body);

            return [];
        },
    );
    await registry.register(credentials);
    await registry.register(credentials);
    assert.deepEqual(bodies[0], bodies[1]);
    const body = bodies[0] as {
        name: string;
        options: {
            name: string;
            type: number;
            name_localizations?: unknown;
            description_localizations?: unknown;
            options?: { name: string; autocomplete?: boolean }[];
        }[];
    }[];
    const parent = body[0];
    assert.equal(parent?.name, "ticket");
    assert.equal(parent?.options.length, 3);
    assert.equal(
        parent?.options.find(option => option.name === "close")?.type,
        ApplicationCommandOptionType.Subcommand,
    );
    const payload = parent?.options.find(option => option.name === "localized");
    assert.equal(payload?.type, ApplicationCommandOptionType.SubcommandGroup);
    assert.deepEqual(payload?.name_localizations, { "en-US": "localized" });
    assert.deepEqual(payload?.description_localizations, {
        "en-US": "Settings",
    });
    assert.equal(payload?.options?.[0]?.name, "search");
    assert.equal(
        (payload?.options?.[0] as { options?: { autocomplete: boolean }[] })
            ?.options?.[0]?.autocomplete,
        true,
    );
    for (const definition of registry.groups.values()) {
        assert.equal("options" in definition.command, false);
    }
    const ticketParent = registry.parents.get("ticket");
    assert.ok(ticketParent);
    assert.equal("options" in ticketParent.command, false);
});

test("eager discovery validation rejects an oversized group before REST", async t => {
    const { root, add, parentFile, groupFile, leafFile } = await fixture(t);

    for (let index = 0; index < 25; index++) {
        await add(
            `[ticket]/{settings}/child-${index}.mjs`,
            leafSource(`child-${index}`),
        );
    }

    const registry = new CommandRegistry();
    t.mock.method(REST.prototype, "get", async () => []);
    const put = t.mock.method(REST.prototype, "put", async () => []);

    await assert.rejects(registry.load(root), error => {
        assert.ok(error instanceof Error);
        assert.ok(error.cause instanceof Error);
        assert.ok(error.message.includes(parentFile));
        assert.ok(error.message.includes(groupFile));
        assert.ok(error.message.includes(leafFile));

        return true;
    });

    assert.equal(put.mock.callCount(), 0);
});

for (const scenario of [
    "invalid-group",
    "invalid-leaf",
    "mutated-group",
    "mutated-parent",
] as const) {
    test(`registration validation blocks REST for ${scenario} and retains source diagnostics`, async t => {
        const { root, parentFile, groupFile, leafFile } = await fixture(t);

        const registry = new CommandRegistry();
        await registry.load(root);
        const group = registry.resolveGroup("ticket", "settings");
        const parent = registry.parents.get("ticket");
        const leaf = registry.resolveSubcommand("ticket", "view", "settings");
        assert.ok(group && parent && leaf);

        if (scenario === "invalid-group") {
            (group.command as { description: string }).description = "";
        }

        if (scenario === "invalid-leaf") {
            (leaf.command as { description: string }).description = "";
        }

        if (scenario === "mutated-group") {
            (group.command as Record<string, unknown>).options = [
                {
                    type: ApplicationCommandOptionType.Subcommand,
                    name: "manual",
                    description: "Manual",
                },
            ];
        }

        if (scenario === "mutated-parent") {
            (parent.command as Record<string, unknown>).options = [
                {
                    type: ApplicationCommandOptionType.Subcommand,
                    name: "manual",
                    description: "Manual",
                },
            ];
        }

        t.mock.method(REST.prototype, "get", async () => []);
        const put = t.mock.method(REST.prototype, "put", async () => []);
        for (let attempt = 0; attempt < 2; attempt++) {
            await assert.rejects(registry.register(credentials), error => {
                assert.ok(error instanceof Error);
                assert.ok(error.cause instanceof Error);
                assert.ok(error.message.includes(parentFile));
                assert.ok(error.message.includes(groupFile));
                assert.ok(error.message.includes(leafFile));

                return true;
            });
        }
        assert.equal(put.mock.callCount(), 0);

        if (scenario === "invalid-group" || scenario === "invalid-leaf") {
            (group.command as { description: string }).description = "Settings";
            (leaf.command as { description: string }).description = "Action";
            await registry.register(credentials);
            assert.equal(put.mock.callCount(), 1);
        }
    });
}

test("indexed deployment errors preserve the cause and parent, group, and leaf sources", async t => {
    const { root, parentFile, groupFile, leafFile } = await fixture(t);
    const registry = new CommandRegistry();
    await registry.load(root);
    const failure = new DiscordAPIError(
        {
            code: 50035,
            message: "Invalid Form Body",
            errors: {
                "0": {
                    options: {
                        _errors: [
                            { code: "INVALID", message: "Invalid option" },
                        ],
                    },
                },
            },
        },
        50035,
        400,
        "PUT",
        "https://discord.com/api/v10/applications/123/commands",
        { body: [] },
    );
    t.mock.method(REST.prototype, "get", async () => []);
    t.mock.method(REST.prototype, "put", async () => {
        throw failure;
    });

    await assert.rejects(registry.register(credentials), error => {
        assert.ok(error instanceof Error);
        assert.equal(error.cause, failure);
        for (const source of [parentFile, groupFile, leafFile]) {
            assert.ok(error.message.includes(source));
        }

        return true;
    });
});

const guards = (scope: string) => `guards: [1, 2].map(index => ctx => {
    const name = "${scope}" + index;
    ctx.interaction.events.push(name + " factory");
    return defineGuard({ name: "test-guard", description: "Denied", run(ctx) { ctx.interaction.events.push(name + " guard"); if (ctx.interaction.failure === name + " error") throw new Error("Guard failed"); return ctx.interaction.failure !== name; } });
}),`;

for (const failure of [
    null,
    "parent1",
    "parent2 error",
    "group1",
    "group2 error",
    "leaf1",
    "leaf2 error",
] as const) {
    test(`grouped guards are lazy, ordered, and stop on ${failure ?? "success"}`, async t => {
        const { root, add } = await fixture(t);
        await add("[tools]/index.mjs", parentSource(guards("parent")));

        await add(
            "[tools]/{settings}/index.mjs",
            groupSource("", guards("group")),
        );

        await add(
            "[tools]/{settings}/view.mjs",
            leafSource("view", guards("leaf")),
        );

        const client = await HyperionClient.create({
            name: "Test",
            root,
            discord: { intents: [] },
            logging: false,
        });

        t.after(() => client.destroy());
        await client.commands.load(root);
        t.mock.method(REST.prototype, "get", async () => []);
        const put = t.mock.method(REST.prototype, "put", async () => []);
        await client.commands.register(credentials);
        assert.equal(put.mock.callCount(), 1);
        const dispatcher = new InteractionDispatcher(client);
        for (let invocation = 0; invocation < 2; invocation++) {
            const events: string[] = [];
            const request = createChatInputInteraction({
                id: "guard-test",
                commandName: "tools",
                options: {
                    getSubcommand: () => "view",
                    getSubcommandGroup: () => "settings",
                },
                user: { id: "user" },
            });
            Object.assign(request.interaction, { events, failure });
            const { reply } = request;
            await dispatcher.dispatch(request.interaction);
            const expected: string[] = [];
            for (const name of [
                "parent1",
                "parent2",
                "group1",
                "group2",
                "leaf1",
                "leaf2",
            ]) {
                expected.push(`${name} factory`, `${name} guard`);
                if (failure?.startsWith(name)) break;
            }

            if (!failure) {
                expected.push("handler");
            }

            assert.deepEqual(events, expected);
            assert.equal(reply.mock.callCount(), 1);

            if (!failure) {
                assert.equal(reply.mock.calls[0]?.arguments[0], "done");
            } else {
                assert.equal(
                    (
                        reply.mock.calls[0]?.arguments[0] as
                            | { flags: number }
                            | undefined
                    )?.flags,
                    MessageFlags.Ephemeral,
                );
            }
        }
    });
}

test("autocomplete selects the group, skips all guard levels, and never falls back to a direct leaf", async t => {
    const { root, add } = await fixture(t);
    const forbidden =
        'guards: [() => { throw new Error("Guard factory must not run"); }],';
    await add("[tools]/index.mjs", parentSource(forbidden));

    await add(
        "[tools]/view.mjs",
        leafSource(
            "view",
            "",
            'async autocomplete(ctx) { await ctx.interaction.respond([{ name: "direct", value: "direct" }]); }',
        ),
    );

    for (const group of ["settings", "archive", "no-hook"]) {
        await add(`[tools]/{${group}}/index.mjs`, groupSource("", forbidden));

        await add(
            `[tools]/{${group}}/view.mjs`,
            leafSource(
                "view",
                forbidden,
                group === "no-hook"
                    ? ""
                    : `async autocomplete(ctx) { await ctx.interaction.respond([{ name: "${group}", value: "${group}" }]); }`,
            ),
        );
    }

    const client = await HyperionClient.create({
        name: "Test",
        root,
        discord: { intents: [] },
        logging: false,
    });

    t.after(() => client.destroy());
    await client.commands.load(root);
    const dispatcher = new InteractionDispatcher(client);
    for (const group of ["settings", "archive", "missing", "no-hook"]) {
        const request = createAutocompleteInteraction({
            id: "complete",
            commandName: "tools",
            user: { id: "user" },
            options: {
                getSubcommand: () => "view",
                getSubcommandGroup: () => group,
            },
        });
        const { respond } = request;
        respond.mock.mockImplementation(async () => {
            assert.equal(request.interaction.responded, false);
        });
        await dispatcher.dispatch(request.interaction);
        assert.equal(respond.mock.callCount(), 1);
        assert.deepEqual(
            respond.mock.calls[0]?.arguments[0],
            group === "missing" || group === "no-hook"
                ? []
                : [{ name: group, value: group }],
        );
    }
    const events: string[] = [];
    const request = createChatInputInteraction({
        id: "unknown-group",
        commandName: "tools",
        options: {
            getSubcommand: () => "view",
            getSubcommandGroup: () => "missing",
        },
        user: { id: "user" },
    });
    Object.assign(request.interaction, { events });
    const { reply } = request;
    await dispatcher.dispatch(request.interaction);
    assert.deepEqual(events, []);
    assert.equal(reply.mock.callCount(), 1);
    assert.equal(
        (reply.mock.calls[0]?.arguments[0] as { flags: number } | undefined)
            ?.flags,
        MessageFlags.Ephemeral,
    );
});
