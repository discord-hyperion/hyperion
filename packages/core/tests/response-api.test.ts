import assert from "node:assert/strict";
import { mock, type TestContext, test } from "node:test";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import {
    ApplicationCommandType,
    ButtonStyle,
    ComponentType,
    MessageFlags,
} from "discord.js";
import {
    createButtonInteraction,
    createChatInputInteraction,
    createModalInteraction,
    createSelectInteraction,
    createUserContextInteraction,
} from "../../../tests/fixtures/interactions.ts";
import { HyperionClient } from "../src/client/index.ts";
import {
    defineCommand,
    defineParentCommand,
    defineSubcommand,
    defineSubcommandGroup,
} from "../src/commands/index.ts";
import {
    defineButton,
    defineModal,
    defineParams,
    defineSelectMenu,
} from "../src/components/index.ts";
import {
    type ErrorFailure,
    type ErrorResponseHandler,
    InteractionDispatcher,
} from "../src/execution/index.ts";
import { defineGuard } from "../src/guards/index.ts";
import { CommandRegistry } from "../src/registries/index.ts";
import { createTestClient } from "./support/test-client.ts";

const createClientWithHook = async (
    t: Pick<TestContext, "after">,
    errorResponse?: ErrorResponseHandler,
) => {
    const records: Record<string, unknown>[] = [];

    const client = await HyperionClient.create({
        root: new URL("./fixtures/empty-bot/", import.meta.url),
        name: "Test",
        discord: { intents: [] },
        ...(errorResponse ? { errorResponse } : {}),
        logging: {
            level: "debug",
            pretty: false,
            progress: false,
            destination: { write: line => records.push(JSON.parse(line)) },
        },
    });

    t.after(() => client.destroy());

    return { client, records, dispatcher: new InteractionDispatcher(client) };
};

const pingCommand = () => ({ name: "ping", description: "Ping" });

const schema = (
    validate: StandardSchemaV1["~standard"]["validate"],
): StandardSchemaV1 => ({
    "~standard": { version: 1, vendor: "test", validate },
});

test("ctx.reply() sends an ephemeral initial response by default and follows up on later calls", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const messages: unknown[] = [];

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: async ctx => {
                messages.push(await ctx.reply("First"));
                messages.push(await ctx.reply("Second"));
                messages.push(
                    await ctx.reply({ content: "Public", ephemeral: false }),
                );
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.equal(fixture.reply.mock.callCount(), 1);
    assert.equal(fixture.editReply.mock.callCount(), 0);
    assert.equal(fixture.followUp.mock.callCount(), 2);
    assert.deepEqual(fixture.reply.mock.calls[0]?.arguments[0], {
        content: "First",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });
    assert.deepEqual(fixture.followUp.mock.calls[0]?.arguments[0], {
        content: "Second",
        flags: MessageFlags.Ephemeral,
    });
    assert.deepEqual(fixture.followUp.mock.calls[1]?.arguments[0], {
        content: "Public",
    });
    assert.deepEqual(messages, [
        { id: "test-message-1", content: "First" },
        { id: "test-message-2", content: "Second" },
        { id: "test-message-3", content: "Public" },
    ]);
});

test("ctx.reply() fills a pending reply deferral with editReply and follows up afterward", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const messages: unknown[] = [];

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            defer: true,
            run: async ctx => {
                messages.push(await ctx.reply("Initial"));
                messages.push(await ctx.reply("Follow-up"));
                messages.push(
                    await ctx.reply({
                        content: "Public follow-up",
                        ephemeral: false,
                    }),
                );
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.equal(fixture.deferReply.mock.callCount(), 1);
    assert.deepEqual(fixture.deferReply.mock.calls[0]?.arguments[0], {
        flags: MessageFlags.Ephemeral,
    });
    assert.equal(fixture.reply.mock.callCount(), 0);
    assert.equal(fixture.editReply.mock.callCount(), 1);
    assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
        content: "Initial",
    });
    assert.equal(fixture.followUp.mock.callCount(), 2);
    assert.deepEqual(fixture.followUp.mock.calls[0]?.arguments[0], {
        content: "Follow-up",
        flags: MessageFlags.Ephemeral,
    });
    assert.deepEqual(fixture.followUp.mock.calls[1]?.arguments[0], {
        content: "Public follow-up",
    });
    assert.deepEqual(messages, [
        { id: "test-message-1", content: "Initial" },
        { id: "test-message-2", content: "Follow-up" },
        { id: "test-message-3", content: "Public follow-up" },
    ]);
});

test("ctx.reply() follows up after a direct editReply or reply without replacing it", async t => {
    const { client, dispatcher } = await createTestClient(t);

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            defer: true,
            run: async ctx => {
                await ctx.interaction.editReply("Direct edit");
                await ctx.reply("Later");
            },
        }),
    );

    const deferred = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(deferred.interaction);

    assert.equal(deferred.editReply.mock.callCount(), 1);
    assert.equal(deferred.followUp.mock.callCount(), 1);
    assert.deepEqual(deferred.followUp.mock.calls[0]?.arguments[0], {
        content: "Later",
        flags: MessageFlags.Ephemeral,
    });

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: async ctx => {
                await ctx.interaction.reply("Direct reply");
                await ctx.reply("After direct reply");
            },
        }),
    );

    const direct = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(direct.interaction);

    assert.equal(direct.reply.mock.callCount(), 1);
    assert.equal(direct.followUp.mock.callCount(), 1);
    assert.deepEqual(direct.followUp.mock.calls[0]?.arguments[0], {
        content: "After direct reply",
        flags: MessageFlags.Ephemeral,
    });
});

test('ctx.reply() always follows up after defer: "update" or ctx.interaction.update()', async t => {
    const { client, dispatcher } = await createTestClient(t);

    client.buttons.set(
        "refresh",
        defineButton({
            customId: "refresh",
            defer: "update",
            ephemeral: false,
            run: async ctx => {
                await ctx.reply("Public follow-up");
                await ctx.reply({ content: "Private", ephemeral: true });
            },
        }),
    );

    const deferredUpdate = createButtonInteraction({ customId: "refresh" });
    await dispatcher.dispatch(deferredUpdate.interaction);

    assert.equal(deferredUpdate.deferUpdate.mock.callCount(), 1);
    assert.equal(deferredUpdate.editReply.mock.callCount(), 0);
    assert.equal(deferredUpdate.reply.mock.callCount(), 0);
    assert.equal(deferredUpdate.followUp.mock.callCount(), 2);
    assert.deepEqual(deferredUpdate.followUp.mock.calls[0]?.arguments[0], {
        content: "Public follow-up",
    });
    assert.deepEqual(deferredUpdate.followUp.mock.calls[1]?.arguments[0], {
        content: "Private",
        flags: MessageFlags.Ephemeral,
    });

    client.buttons.set(
        "direct-update",
        defineButton({
            customId: "direct-update",
            run: async ctx => {
                await ctx.interaction.update({ content: "Updated source" });
                await ctx.reply("After update");
            },
        }),
    );

    const directUpdate = createButtonInteraction({ customId: "direct-update" });
    await dispatcher.dispatch(directUpdate.interaction);

    assert.equal(directUpdate.update.mock.callCount(), 1);
    assert.equal(directUpdate.editReply.mock.callCount(), 0);
    assert.equal(directUpdate.reply.mock.callCount(), 0);
    assert.equal(directUpdate.followUp.mock.callCount(), 1);
    assert.deepEqual(directUpdate.followUp.mock.calls[0]?.arguments[0], {
        content: "After update",
        flags: MessageFlags.Ephemeral,
    });
});

test("concurrent ctx.reply() calls serialize into one initial response followed by ordered follow-ups", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const events: string[] = [];
    let releaseFirst = () => {};
    const firstGate = new Promise<void>(resolve => {
        releaseFirst = resolve;
    });
    const results: unknown[] = [];

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: async ctx => {
                const pending = Promise.all([
                    ctx.reply("First"),
                    ctx.reply("Second"),
                    ctx.reply("Third"),
                ]);
                await Promise.resolve();
                events.push("releasing-first");
                releaseFirst();
                results.push(...(await pending));
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    fixture.reply.mock.mockImplementation(async (options: unknown) => {
        events.push("reply:start");
        await firstGate;
        events.push("reply:end");

        return {
            resource: {
                message: {
                    id: "msg-1",
                    content: (options as { content: string }).content,
                },
            },
        };
    });
    fixture.followUp.mock.mockImplementation(async (options: unknown) => {
        const content = (options as { content: string }).content;
        events.push(`followUp:${content}`);

        return { id: `msg-${content}`, content };
    });

    await dispatcher.dispatch(fixture.interaction);

    assert.deepEqual(events, [
        "reply:start",
        "releasing-first",
        "reply:end",
        "followUp:Second",
        "followUp:Third",
    ]);
    assert.deepEqual(results, [
        { id: "msg-1", content: "First" },
        { id: "msg-Second", content: "Second" },
        { id: "msg-Third", content: "Third" },
    ]);
});

test("a failed queued ctx.reply() does not block later calls", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const errors: unknown[] = [];
    const sent: unknown[] = [];

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            defer: true,
            run: async ctx => {
                const first = ctx
                    .reply({ content: "Conflict", ephemeral: false })
                    .catch(error => {
                        errors.push(error);

                        return undefined;
                    });
                const second = ctx.reply("Recovered");
                const [, message] = await Promise.all([first, second]);
                sent.push(message);
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.equal(errors.length, 1);
    assert.match((errors[0] as Error).message, /deferral is already ephemeral/);
    assert.equal(fixture.editReply.mock.callCount(), 1);
    assert.deepEqual(sent, [{ id: "test-message-1", content: "Recovered" }]);
});

test("ephemeral visibility conflicts throw only when a reply deferral fixed the opposite visibility", async t => {
    const { client, dispatcher } = await createTestClient(t);

    for (const deferredEphemeral of [true, false]) {
        const caught: Error[] = [];

        client.commands.set(
            "ping",
            defineCommand({
                command: pingCommand(),
                defer: true,
                ephemeral: deferredEphemeral,
                run: async ctx => {
                    try {
                        await ctx.reply({
                            content: "Wrong visibility",
                            ephemeral: !deferredEphemeral,
                        });
                    } catch (error) {
                        caught.push(error as Error);
                    }

                    // Matching explicit visibility succeeds on the pending deferral.
                    await ctx.reply({
                        content: "Matching",
                        ephemeral: deferredEphemeral,
                    });

                    // Opposite visibility is allowed once the initial response is sent.
                    await ctx.reply({
                        content: "Follow-up opposite",
                        ephemeral: !deferredEphemeral,
                    });
                },
            }),
        );

        const fixture = createChatInputInteraction({ commandName: "ping" });
        await dispatcher.dispatch(fixture.interaction);

        assert.equal(caught.length, 1);
        assert.match(
            caught[0]?.message ?? "",
            deferredEphemeral
                ? /public initial response.*already ephemeral/
                : /ephemeral initial response.*already public/,
        );
        assert.equal(fixture.editReply.mock.callCount(), 1);
        assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
            content: "Matching",
        });
        assert.equal(fixture.followUp.mock.callCount(), 1);
        assert.deepEqual(fixture.followUp.mock.calls[0]?.arguments[0], {
            content: "Follow-up opposite",
            ...(deferredEphemeral ? {} : { flags: MessageFlags.Ephemeral }),
        });
    }
});

test("handler ephemeral: false defers publicly and defaults responses to public", async t => {
    const { client, dispatcher } = await createTestClient(t);

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            defer: true,
            ephemeral: false,
            run: async ctx => {
                await ctx.reply("Public initial");
                await ctx.reply("Public follow-up");

                await ctx.reply({
                    content: "Private override",
                    ephemeral: true,
                });
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.equal(fixture.deferReply.mock.callCount(), 1);
    assert.equal(fixture.deferReply.mock.calls[0]?.arguments[0], undefined);
    assert.equal(fixture.interaction.ephemeral, false);
    assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
        content: "Public initial",
    });
    assert.deepEqual(fixture.followUp.mock.calls[0]?.arguments[0], {
        content: "Public follow-up",
    });
    assert.deepEqual(fixture.followUp.mock.calls[1]?.arguments[0], {
        content: "Private override",
        flags: MessageFlags.Ephemeral,
    });
});

test("ctx.reply() detects every layout component type, passes through other flags, and accepts renderMessage() payloads", async t => {
    const { client, dispatcher } = await createTestClient(t);

    const layoutCases: [string, unknown[]][] = [
        [
            "container",
            [
                {
                    type: ComponentType.Container,
                    components: [
                        { type: ComponentType.TextDisplay, content: "Inside" },
                    ],
                },
            ],
        ],
        ["text display", [{ type: ComponentType.TextDisplay, content: "Hi" }]],
        [
            "section",
            [
                {
                    type: ComponentType.Section,
                    components: [
                        { type: ComponentType.TextDisplay, content: "Hi" },
                    ],
                    accessory: {
                        type: ComponentType.Thumbnail,
                        media: { url: "https://example.com/a.png" },
                    },
                },
            ],
        ],
        [
            "media gallery",
            [
                {
                    type: ComponentType.MediaGallery,
                    items: [{ media: { url: "https://example.com/a.png" } }],
                },
            ],
        ],
        ["separator", [{ type: ComponentType.Separator }]],
        [
            "file",
            [
                {
                    type: ComponentType.File,
                    file: { url: "attachment://report.txt" },
                },
            ],
        ],
        [
            "thumbnail",
            [
                {
                    type: ComponentType.Thumbnail,
                    media: { url: "https://example.com/a.png" },
                },
            ],
        ],
        [
            "JSONEncodable layout",
            [
                {
                    toJSON: () => ({
                        type: ComponentType.TextDisplay,
                        content: "Encoded",
                    }),
                },
            ],
        ],
        [
            "mixed action row and layout",
            [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        {
                            type: ComponentType.Button,
                            style: ButtonStyle.Primary,
                            custom_id: "ok",
                            label: "OK",
                        },
                    ],
                },
                { type: ComponentType.TextDisplay, content: "Below" },
            ],
        ],
    ];

    for (const [label, components] of layoutCases) {
        client.commands.set(
            "ping",
            defineCommand({
                command: pingCommand(),
                ephemeral: false,
                run: async ctx => {
                    await ctx.reply({
                        components: components as never,
                        flags: ["SuppressNotifications"],
                    });
                },
            }),
        );

        const fixture = createChatInputInteraction({ commandName: "ping" });
        await dispatcher.dispatch(fixture.interaction);

        assert.equal(fixture.reply.mock.callCount(), 1, label);
        assert.deepEqual(
            fixture.reply.mock.calls[0]?.arguments[0],
            {
                components,
                flags:
                    MessageFlags.SuppressNotifications |
                    MessageFlags.IsComponentsV2,
                withResponse: true,
            },
            label,
        );
    }

    // ActionRow-only messages are not layout messages.
    const actionRow = {
        type: ComponentType.ActionRow,
        components: [
            {
                type: ComponentType.Button,
                style: ButtonStyle.Primary,
                custom_id: "ok",
                label: "OK",
            },
        ],
    } as const;
    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: async ctx => {
                await ctx.reply({
                    content: "Normal",
                    embeds: [{ description: "Embed" }],
                    components: [actionRow],
                    flags: MessageFlags.SuppressEmbeds,
                });
            },
        }),
    );

    const standard = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(standard.interaction);
    const standardCall = standard.reply.mock.calls[0]?.arguments[0] as {
        flags: number;
    };
    assert.equal(
        standardCall.flags,
        MessageFlags.SuppressEmbeds | MessageFlags.Ephemeral,
    );

    // renderMessage()-shaped payload (including ActionRow-only layout message) preserves IsComponentsV2.
    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: async ctx => {
                await ctx.reply({
                    components: [actionRow],
                    flags: ["IsComponentsV2"] as const,
                });
            },
        }),
    );

    const rendered = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(rendered.interaction);
    assert.deepEqual(rendered.reply.mock.calls[0]?.arguments[0], {
        components: [actionRow],
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
        withResponse: true,
    });
});

test("ctx.reply() sets IsComponentsV2 on editReply for deferred layout messages", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const display = {
        type: ComponentType.TextDisplay,
        content: "Deferred layout",
    } as const;

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            defer: true,
            run: async ctx => {
                await ctx.reply({ components: [display] });
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
        components: [display],
        flags: MessageFlags.IsComponentsV2,
    });
});

test("ctx.reply() rejects Ephemeral in flags at runtime", async t => {
    const { client, dispatcher, records } = await createTestClient(t);

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: async ctx => {
                await ctx.reply({
                    content: "Nope",
                    // @ts-expect-error Exercise runtime validation for JS callers.
                    flags: MessageFlags.Ephemeral,
                });
            },
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    const failed = records.find(record => record.event === "command.failed");
    assert.ok(failed);
    assert.match(
        (failed.err as { message?: string } | undefined)?.message ?? "",
        /ephemeral on the reply payload/,
    );
});

test("handler-level defer and ephemeral validate on all executable handlers and are absent on parents and groups", async t => {
    const { client, dispatcher } = await createTestClient(t);

    const userCmd = defineCommand({
        command: { type: ApplicationCommandType.User, name: "Inspect" },
        defer: true,
        ephemeral: false,
        run: async ctx => {
            await ctx.reply("User inspected");
        },
    });
    assert.equal(userCmd.defer, true);
    assert.equal(userCmd.ephemeral, false);

    client.commands.set(
        CommandRegistry.key("Inspect", ApplicationCommandType.User),
        userCmd,
    );
    const userFixture = createUserContextInteraction({
        commandName: "Inspect",
    });
    await dispatcher.dispatch(userFixture.interaction);
    assert.equal(userFixture.deferReply.mock.callCount(), 1);
    assert.equal(userFixture.deferReply.mock.calls[0]?.arguments[0], undefined);
    assert.deepEqual(userFixture.editReply.mock.calls[0]?.arguments[0], {
        content: "User inspected",
    });

    // Commands and subcommands reject defer: "update" and non-boolean options.
    assert.throws(
        () =>
            defineCommand({
                command: pingCommand(),
                // @ts-expect-error Commands cannot defer with "update".
                defer: "update",
                run: () => {},
            }),
        /no message to update/,
    );
    assert.throws(
        () =>
            defineSubcommand({
                command: { name: "sub", description: "Sub" },
                // @ts-expect-error Subcommands cannot defer with "update".
                defer: "update",
                run: () => {},
            }),
        /no message to update/,
    );
    assert.throws(
        () =>
            defineButton({
                customId: "bad",
                // @ts-expect-error Runtime validation for invalid defer.
                defer: "later",
                run: () => {},
            }),
        /boolean or "update"/,
    );
    assert.throws(
        () =>
            defineSelectMenu({
                componentType: ComponentType.StringSelect,
                customId: "bad",
                // @ts-expect-error Runtime validation for invalid ephemeral.
                ephemeral: "yes",
                run: () => {},
            }),
        /ephemeral must be a boolean/,
    );

    const parent = defineParentCommand({
        command: { name: "parent", description: "Parent" },
    });
    const group = defineSubcommandGroup({
        command: { name: "group", description: "Group" },
    });
    assert.equal("defer" in parent, false);
    assert.equal("ephemeral" in parent, false);
    assert.equal("defer" in group, false);
    assert.equal("ephemeral" in group, false);
});

test("ctx.reply() works inside guard run() and onFail() and defers only after guards pass", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const guard = defineGuard({
        name: "custom-deny",
        description: "Denied",
        run: () => false,
        onFail: async ctx => {
            await ctx.reply("Handled in onFail");
        },
    });

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            defer: true,
            guards: [guard],
            run: () => assert.fail("Handler must not run"),
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.equal(fixture.deferReply.mock.callCount(), 0);
    assert.equal(fixture.reply.mock.callCount(), 1);
    assert.deepEqual(fixture.reply.mock.calls[0]?.arguments[0], {
        content: "Handled in onFail",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });
});

test("errorResponse hook handles unavailable, rejected, and failed invocations with ephemeral default", async t => {
    const failures: ErrorFailure[] = [];

    const { client, dispatcher } = await createClientWithHook(
        t,
        async (ctx, failure) => {
            failures.push(failure);

            if (failure.kind === "unavailable") {
                await ctx.reply("Custom unavailable");
            } else if (failure.kind === "rejected") {
                await ctx.reply(`Blocked by ${failure.guard.name}`);
            } else {
                await ctx.reply(`Failed at ${failure.stage}`);
            }
        },
    );

    // 1. Unavailable command
    const unavailable = createChatInputInteraction({ commandName: "missing" });
    await dispatcher.dispatch(unavailable.interaction);
    assert.deepEqual(unavailable.reply.mock.calls[0]?.arguments[0], {
        content: "Custom unavailable",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    // 2. Guard rejection on a public (ephemeral: false) handler still defaults to ephemeral in hook
    const deny = defineGuard({
        name: "beta-only",
        description: "Beta only",
        run: () => false,
    });
    client.commands.set(
        "public-guarded",
        defineCommand({
            command: { name: "public-guarded", description: "Guarded" },
            ephemeral: false,
            guards: [deny],
            run: () => {},
        }),
    );
    const rejected = createChatInputInteraction({
        commandName: "public-guarded",
    });
    await dispatcher.dispatch(rejected.interaction);
    assert.deepEqual(rejected.reply.mock.calls[0]?.arguments[0], {
        content: "Blocked by beta-only",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    // 3. Handler failure on a public handler still defaults to ephemeral in hook
    const boom = new Error("Boom");
    client.commands.set(
        "public-fails",
        defineCommand({
            command: { name: "public-fails", description: "Fails" },
            ephemeral: false,
            run: () => {
                throw boom;
            },
        }),
    );
    const failed = createChatInputInteraction({ commandName: "public-fails" });
    await dispatcher.dispatch(failed.interaction);
    assert.deepEqual(failed.reply.mock.calls[0]?.arguments[0], {
        content: "Failed at handler",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    // 4. Failure at params stage
    const params = defineParams({
        id: "broken",
        keys: ["id"],
        schema: schema(() => {
            throw new Error("Params boom");
        }),
    });
    client.buttons.routes.set(
        params.id,
        defineButton({
            params,
            ephemeral: false,
            run: () => {},
        }),
    );
    const paramsFail = createButtonInteraction({
        customId: "broken:123",
    });
    await dispatcher.dispatch(paramsFail.interaction);
    assert.deepEqual(paramsFail.reply.mock.calls[0]?.arguments[0], {
        content: "Failed at params",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    // 5. Failure at defer stage (modal not opened from a message)
    client.modals.set(
        "bad-modal",
        defineModal({
            customId: "bad-modal",
            defer: "update",
            ephemeral: false,
            run: () => {},
        }),
    );
    const deferFail = createModalInteraction({ customId: "bad-modal" });
    await dispatcher.dispatch(deferFail.interaction);
    assert.deepEqual(deferFail.reply.mock.calls[0]?.arguments[0], {
        content: "Failed at defer",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    // 6. Failure after a public reply deferral fills the pending deferral without throwing
    client.commands.set(
        "public-deferred-fail",
        defineCommand({
            command: {
                name: "public-deferred-fail",
                description: "Deferred fail",
            },
            defer: true,
            ephemeral: false,
            run: () => {
                throw new Error("Deferred boom");
            },
        }),
    );
    const deferredFail = createChatInputInteraction({
        commandName: "public-deferred-fail",
    });
    await dispatcher.dispatch(deferredFail.interaction);
    assert.equal(deferredFail.editReply.mock.callCount(), 1);
    assert.deepEqual(deferredFail.editReply.mock.calls[0]?.arguments[0], {
        content: "Failed at handler",
    });

    // 7. Failure after input stage
    client.selectMenus.set(
        "input-fail",
        defineSelectMenu({
            componentType: ComponentType.StringSelect,
            customId: "input-fail",
            ephemeral: false,
            input: {
                schema: schema(() => {
                    throw new Error("Input boom");
                }),
            },
            run: () => {},
        }),
    );
    const inputFail = createSelectInteraction(ComponentType.StringSelect, {
        customId: "input-fail",
        values: ["a"],
    });
    await dispatcher.dispatch(inputFail.interaction);
    assert.deepEqual(inputFail.reply.mock.calls[0]?.arguments[0], {
        content: "Failed at input",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });

    assert.deepEqual(
        failures.map(failure =>
            failure.kind === "failed"
                ? `${failure.kind}:${failure.stage}`
                : failure.kind === "rejected"
                  ? `${failure.kind}:${failure.guard.name}`
                  : failure.kind,
        ),
        [
            "unavailable",
            "rejected:beta-only",
            "failed:handler",
            "failed:params",
            "failed:defer",
            "failed:handler",
            "failed:input",
        ],
    );
    const handlerFailure = failures[2];
    assert.equal(handlerFailure?.kind, "failed");
    assert.equal(handlerFailure.error, boom);
});

test("guard onFail wins over errorResponse hook", async t => {
    const hook = mock.fn<ErrorResponseHandler>(async () => {});
    const { client, dispatcher } = await createClientWithHook(t, hook);
    const guard = defineGuard({
        name: "owned",
        description: "Owned",
        run: () => false,
        onFail: async ctx => {
            await ctx.reply("Guard owned it");
        },
    });

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            guards: [guard],
            run: () => {},
        }),
    );

    const fixture = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(fixture.interaction);

    assert.equal(hook.mock.callCount(), 0);
    assert.deepEqual(fixture.reply.mock.calls[0]?.arguments[0], {
        content: "Guard owned it",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });
});

test("if errorResponse throws, Hyperion logs and sends the built-in response; if that fails, only logs", async t => {
    const { client, dispatcher, records } = await createClientWithHook(
        t,
        async () => {
            throw new Error("Hook crashed");
        },
    );

    client.commands.set(
        "ping",
        defineCommand({
            command: pingCommand(),
            run: () => {
                throw new Error("Handler crashed");
            },
        }),
    );

    const recovered = createChatInputInteraction({ commandName: "ping" });
    await dispatcher.dispatch(recovered.interaction);

    assert.equal(recovered.reply.mock.callCount(), 1);
    assert.deepEqual(recovered.reply.mock.calls[0]?.arguments[0], {
        content: "Something went wrong while running this command.",
        flags: MessageFlags.Ephemeral,
    });
    assert.deepEqual(
        records
            .filter(record => record.level === 50)
            .map(record => record.event),
        ["command.failed", "command.error-response.hook-failed"],
    );

    // Now make the built-in fallback fail too.
    records.length = 0;
    const doubleFailure = createChatInputInteraction({ commandName: "ping" });
    doubleFailure.reply.mock.mockImplementation(async () => {
        throw new Error("Interaction expired");
    });

    await dispatcher.dispatch(doubleFailure.interaction);

    assert.deepEqual(
        records
            .filter(record => record.level === 50)
            .map(record => record.event),
        [
            "command.failed",
            "command.error-response.hook-failed",
            "command.error-response.failed",
        ],
    );
});

test("HyperionClient.create rejects a non-function errorResponse option", async () => {
    await assert.rejects(
        HyperionClient.create({
            root: new URL("./fixtures/empty-bot/", import.meta.url),
            name: "Test",
            discord: { intents: [] },
            logging: false,
            // @ts-expect-error Runtime validation for JS callers.
            errorResponse: "not-a-function",
        }),
        /errorResponse must be a function/,
    );
});
