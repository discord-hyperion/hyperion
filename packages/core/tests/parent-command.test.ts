import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
    ApplicationCommandOptionType,
    ApplicationCommandType,
    ApplicationIntegrationType,
    InteractionContextType,
    PermissionFlagsBits,
} from "discord.js";
import {
    type CommandContext,
    defineGuard,
    defineParentCommand,
    defineSubcommand,
    type GuardProvider,
    type ParentCommandData,
    type SubcommandData,
} from "../src/index.ts";

const createParent = (
    command: ParentCommandData = { description: "Tools" },
    guards?: readonly GuardProvider<CommandContext>[],
) =>
    defineParentCommand({
        command,
        ...(guards === undefined ? {} : { guards }),
    });

const createLeaf = (
    command: SubcommandData = { name: "ping", description: "Ping" },
    guards?: readonly GuardProvider<CommandContext>[],
) =>
    defineSubcommand({
        command,
        ...(guards === undefined ? {} : { guards }),
        run: async () => {},
    });

const check = () =>
    defineGuard({
        name: "Check",
        description: "Denied",
        run: (_ctx: CommandContext) => {
            return true;
        },
    });

test("parent serialization validates composed declarations without mutating the parent", () => {
    const parent = createParent();
    const leaf = createLeaf({ name: "invalid", description: "" });

    assert.throws(() => parent.serialize("tools", [leaf]));
    assert.equal("options" in parent.command, false);
});

test("parents and leaves retain plain declarations and separate executable roles", () => {
    const parentData: ParentCommandData = { description: "Tools" };
    const leafData: SubcommandData = { name: "ping", description: "Ping" };
    const parent = createParent(parentData);
    const leaf = createLeaf(leafData);

    assert.equal(parent.command, parentData);
    assert.equal(leaf.command, leafData);
    assert.equal("run" in parent, false);
    assert.equal("commandType" in leaf, false);
    assert.equal("serialize" in leaf, false);
    assert.deepEqual(parent.guards, []);
    assert.deepEqual(leaf.guards, []);
});

for (const [label, invalid] of [
    [
        "user context command",
        { type: ApplicationCommandType.User, name: "Inspect" },
    ],
    [
        "message context command",
        { type: ApplicationCommandType.Message, name: "Inspect" },
    ],
    [
        "object with toJSON()",
        { description: "Tools", toJSON: () => ({ name: "tools" }) },
    ],
    ["class instance", new Map()],
] as const) {
    test(`parent rejects invalid declaration: ${label}`, () => {
        assert.throws(
            () => createParent(invalid as unknown as ParentCommandData),
            TypeError,
        );
    });
}

for (const [label, invalid] of [
    [
        "subcommand group type",
        {
            type: ApplicationCommandOptionType.SubcommandGroup,
            name: "group",
            description: "Group",
        },
    ],
    [
        "string option type",
        {
            type: ApplicationCommandOptionType.String,
            name: "ping",
            description: "Ping",
        },
    ],
    [
        "object with toJSON()",
        {
            name: "ping",
            description: "Ping",
            toJSON: () => ({ name: "ping", description: "Ping", type: 1 }),
        },
    ],
    ["class instance", new Map()],
] as const) {
    test(`leaf rejects invalid declaration: ${label}`, () => {
        assert.throws(
            () => createLeaf(invalid as unknown as SubcommandData),
            TypeError,
        );
    });
}

const manualOptions = {
    subcommand: [
        {
            type: ApplicationCommandOptionType.Subcommand,
            name: "manual",
            description: "Manual child",
        },
    ],
    group: [
        {
            type: ApplicationCommandOptionType.SubcommandGroup,
            name: "manual",
            description: "Manual group",
            options: [
                {
                    type: ApplicationCommandOptionType.Subcommand,
                    name: "nested",
                    description: "Nested child",
                },
            ],
        },
    ],
    ordinary: [
        {
            type: ApplicationCommandOptionType.String,
            name: "query",
            description: "Query",
        },
    ],
};

for (const [name, options] of Object.entries(manualOptions)) {
    test(`parent rejects manual ${name} options during construction`, () => {
        const command = { description: "Tools", options };

        assert.throws(() =>
            createParent(command as unknown as ParentCommandData),
        );
    });

    test(`parent rejects manual ${name} options attached after it's defined`, () => {
        const parent = createParent();
        (parent.command as Record<string, unknown>).options = options;

        assert.throws(() => parent.serialize("tools", [createLeaf()]));
    });
}

test("parent serialization preserves metadata and discovered leaf options", () => {
    const command: ParentCommandData = {
        description: "Tool commands",
        descriptionLocalizations: { "en-US": "Tool commands" },
        nameLocalizations: { "en-US": "tools" },
        contexts: [InteractionContextType.Guild],
        integrationTypes: [ApplicationIntegrationType.GuildInstall],
        defaultMemberPermissions: PermissionFlagsBits.ManageGuild,
        nsfw: true,
    };
    const parent = createParent(command);
    const leaf = createLeaf({
        name: "search",
        description: "Search",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "query",
                description: "Query",
                required: true,
                autocomplete: true,
            },
        ],
    });
    const payload = parent.serialize("tools", [leaf]);

    assert.equal(payload.name, "tools");
    assert.equal(payload.description, "Tool commands");
    assert.deepEqual(payload.name_localizations, { "en-US": "tools" });
    assert.deepEqual(payload.description_localizations, {
        "en-US": "Tool commands",
    });
    assert.deepEqual(payload.contexts, [InteractionContextType.Guild]);
    assert.deepEqual(payload.integration_types, [
        ApplicationIntegrationType.GuildInstall,
    ]);
    assert.equal(
        payload.default_member_permissions,
        PermissionFlagsBits.ManageGuild.toString(),
    );
    assert.equal(payload.nsfw, true);
    assert.deepEqual(payload.options, [
        {
            type: ApplicationCommandOptionType.Subcommand,
            name: "search",
            description: "Search",
            options: [
                {
                    type: ApplicationCommandOptionType.String,
                    name: "query",
                    description: "Query",
                    required: true,
                    autocomplete: true,
                },
            ],
        },
    ]);
    assert.equal("options" in command, false);
});

test("parent accepts a matching explicit name and rejects a mismatched name", () => {
    const matching = createParent({ name: "tools", description: "Tools" });
    assert.equal(matching.serialize("tools", [createLeaf()]).name, "tools");

    const mismatched = createParent({ name: "other", description: "Tools" });
    assert.throws(() => mismatched.serialize("tools", [createLeaf()]));
    assert.equal(mismatched.command.name, "other");
    assert.equal("options" in mismatched.command, false);
});

test("parent rejects an empty discovered child list", () => {
    const parent = createParent();

    assert.throws(() => parent.serialize("tools", []));
    assert.equal("options" in parent.command, false);
});

test("repeated parent serialization uses only the current discovered children", () => {
    const parent = createParent();
    const first = createLeaf();
    const second = createLeaf({ name: "echo", description: "Echo" });
    const children = Object.freeze([first, second]);
    const firstPayload = parent.serialize("tools", children);

    assert.equal("options" in parent.command, false);
    assert.deepEqual(parent.serialize("tools", children), firstPayload);
    assert.deepEqual(parent.serialize("tools", [second]).options, [
        {
            type: ApplicationCommandOptionType.Subcommand,
            name: "echo",
            description: "Echo",
        },
    ]);
    assert.deepEqual(
        firstPayload.options?.map(option => option.name),
        ["ping", "echo"],
    );
    assert.equal("options" in parent.command, false);
});

test("validation failure leaves the parent untouched and allows a corrected retry", () => {
    const parent = createParent();
    const brokenData = { name: "broken", description: "" };
    const broken = createLeaf(brokenData);

    assert.throws(() => parent.serialize("tools", [createLeaf(), broken]));
    assert.equal("options" in parent.command, false);
    brokenData.description = "Fixed";
    assert.deepEqual(parent.serialize("tools", [broken]).options, [
        {
            type: ApplicationCommandOptionType.Subcommand,
            name: "broken",
            description: "Fixed",
        },
    ]);
    assert.equal("options" in parent.command, false);
});

for (const [name, create] of [
    [
        "parent",
        (guards: readonly GuardProvider[]) => createParent(undefined, guards),
    ],
    [
        "leaf",
        (guards: readonly GuardProvider[]) => createLeaf(undefined, guards),
    ],
] as const) {
    test(`${name} validates and freezes copied guards without invoking factories`, () => {
        const guard = check();
        const factory = mock.fn(() => {
            throw new Error("Factory must remain lazy");
        });
        const providers: GuardProvider[] = [guard, factory];
        const handler = create(providers);

        assert.notEqual(handler.guards, providers);
        assert.deepEqual(handler.guards, [guard, factory]);
        assert.ok(Object.isFrozen(handler.guards));
        providers.length = 0;
        assert.deepEqual(handler.guards, [guard, factory]);
        assert.equal(factory.mock.callCount(), 0);

        // A lookalike with every field still is not a guard from defineGuard().
        const lookalike = { name: "x", description: "y", run: () => true };
        for (const invalid of [null, {}, { run: () => true }, lookalike]) {
            assert.throws(() => create([invalid as unknown as GuardProvider]));
        }
    });
}
