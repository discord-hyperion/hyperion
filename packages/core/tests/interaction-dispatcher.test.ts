import assert from "node:assert/strict";
import { mock, type TestContext, test } from "node:test";
import { ChatInputCommandBuilder } from "@discordjs/builders";
import { Events, InteractionType, MessageFlags } from "discord.js";
import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import { HyperionClient } from "../src/client/index.ts";
import { type CommandContext, defineCommand } from "../src/commands/index.ts";
import { InteractionDispatcher } from "../src/execution/index.ts";
import { createTestClient } from "./support/test-client.ts";

// Pino's numeric level for error records.
const error = 50;

const testCommand = (execute: (ctx: CommandContext) => void | Promise<void>) =>
    defineCommand({
        builder: new ChatInputCommandBuilder()
            .setName("ping")
            .setDescription("A test command"),
        run: execute,
    });

const createInteraction = (
    state: {
        deferred?: boolean;
        replied?: boolean;
        ephemeral?: boolean | null;
    } = {},
) =>
    createChatInputInteraction({
        id: "test-interaction",
        user: { id: "test-owner" },
        commandName: "ping",
        ...state,
    });

const setup = async (t: TestContext) => {
    const result = await createTestClient(t);
    t.mock.method(result.client, "getOwnerId", async () => "test-owner");

    return result;
};

test("passes a fresh context to the command", async t => {
    const { client, dispatcher } = await setup(t);
    const contexts: CommandContext[] = [];
    const handler = testCommand(async ctx => {
        contexts.push(ctx);
    });
    client.commands.set("ping", handler);
    const first = createInteraction();
    const second = createInteraction();
    await dispatcher.dispatch(first.interaction);
    await dispatcher.dispatch(second.interaction);

    assert.equal(contexts[0]?.client, client);
    assert.equal(contexts[0]?.interaction, first.interaction);
    assert.equal(contexts[1]?.interaction, second.interaction);
    assert.notEqual(contexts[0], contexts[1]);
    assert.equal(first.reply.mock.callCount(), 0);
    assert.equal(first.deferReply.mock.callCount(), 0);
});

test("ignores interaction types it does not dispatch", async t => {
    const { client, dispatcher } = await setup(t);
    const execute = mock.fn(async () => undefined);
    client.commands.set("ping", testCommand(execute));
    const fixture = createInteraction();
    // Deliberately unsupported interaction: leave every dispatch predicate false.
    Object.assign(fixture.interaction, { type: InteractionType.Ping });
    await dispatcher.dispatch(fixture.interaction);
    assert.equal(execute.mock.callCount(), 0);
    assert.equal(fixture.reply.mock.callCount(), 0);
});

test("acknowledges a stale command with a private unavailable response", async t => {
    const { dispatcher } = await setup(t);
    const fixture = createInteraction();
    await dispatcher.dispatch(fixture.interaction);
    assert.deepEqual(fixture.reply.mock.calls[0]?.arguments[0], {
        content: "This command is no longer available. Please try again later.",
        flags: MessageFlags.Ephemeral,
    });
});

for (const phase of ["new", "deferred", "replied"] as const) {
    test(`handles a command failure after the ${phase} acknowledgment state`, async t => {
        const { client, dispatcher, records } = await setup(t);
        client.commands.set(
            "ping",
            testCommand(async () => {
                throw new Error("Internal service details");
            }),
        );
        const fixture = createInteraction({
            deferred: phase !== "new",
            replied: phase === "replied",
            ephemeral: phase === "new" ? null : false,
        });

        await dispatcher.dispatch(fixture.interaction);

        const content = "Something went wrong while running this command.";
        const errors = records.filter(record => record.level === error);
        assert.deepEqual(
            errors.map(record => record.event),
            ["command.failed"],
        );
        assert.equal(
            (errors[0]?.err as { message?: string } | undefined)?.message,
            "Internal service details",
        );
        assert.equal(fixture.reply.mock.callCount(), phase === "new" ? 1 : 0);
        assert.equal(
            fixture.editReply.mock.callCount(),
            phase === "deferred" ? 1 : 0,
        );
        assert.equal(
            fixture.followUp.mock.callCount(),
            phase === "replied" ? 1 : 0,
        );

        if (phase === "deferred") {
            assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
                content,
            });
        } else {
            const response = phase === "new" ? fixture.reply : fixture.followUp;
            assert.deepEqual(response.mock.calls[0]?.arguments[0], {
                content,
                flags: MessageFlags.Ephemeral,
            });
        }
    });
}

test("falls back to a private follow-up when a deferred reply cannot take content", async t => {
    const { client, dispatcher, records } = await setup(t);
    client.commands.set(
        "ping",
        testCommand(async () => {
            throw new Error("Failed after editing into a layout message");
        }),
    );
    const fixture = createInteraction({ deferred: true, ephemeral: false });
    // Discord rejects content on a reply already edited into a layout message.
    fixture.editReply.mock.mockImplementation(async () => {
        throw new Error("Cannot send content with IS_COMPONENTS_V2");
    });

    await dispatcher.dispatch(fixture.interaction);

    const content = "Something went wrong while running this command.";
    assert.equal(fixture.editReply.mock.callCount(), 1);
    assert.deepEqual(fixture.followUp.mock.calls[0]?.arguments[0], {
        content,
        flags: MessageFlags.Ephemeral,
    });
    assert.ok(
        records.some(
            record => record.event === "command.error-response.fallback",
        ),
    );
    // Only the handler failure is an error; the fallback succeeded.
    assert.deepEqual(
        records
            .filter(record => record.level === error)
            .map(record => record.event),
        ["command.failed"],
    );
});

test("contains synchronous throws and failed error responses in the event listener", async t => {
    const { client, records } = await setup(t);
    client.commands.set(
        "ping",
        testCommand(() => {
            throw new Error("Synchronous failure");
        }),
    );
    const fixture = createInteraction();
    fixture.reply.mock.mockImplementation(async () => {
        throw new Error("Interaction expired");
    });

    client.emit(Events.InteractionCreate, fixture.interaction);
    await client.waitForAllListenersToComplete();

    assert.deepEqual(
        records
            .filter(record => record.level === error)
            .map(record => record.event),
        ["command.failed", "command.error-response.failed"],
    );
    assert.equal(fixture.reply.mock.callCount(), 1);
});

test("does not acknowledge before a handler opens a modal", async t => {
    const { client, dispatcher } = await setup(t);
    const fixture = createInteraction();
    client.commands.set(
        "ping",
        testCommand(async ctx => {
            await ctx.interaction.showModal({
                custom_id: "test",
                title: "Test",
                components: [],
            });
        }),
    );
    await dispatcher.dispatch(fixture.interaction);
    assert.equal(fixture.showModal.mock.callCount(), 1);
    assert.equal(fixture.reply.mock.callCount(), 0);
    assert.equal(fixture.deferReply.mock.callCount(), 0);
});

// Owns its client because destroy() is the subject of the test.
test("attaches one interaction listener and removes it on destroy", async () => {
    const client = await HyperionClient.create({
        name: "Test",
        root: new URL("./fixtures/empty-bot/", import.meta.url),
        discord: { intents: [] },
        logging: false,
    });

    const before = client.listenerCount(Events.InteractionCreate);
    const dispatcher = new InteractionDispatcher(client);

    dispatcher.attach();
    dispatcher.attach();
    assert.equal(client.listenerCount(Events.InteractionCreate), before + 1);
    dispatcher.detach();
    assert.equal(client.listenerCount(Events.InteractionCreate), before);

    await client.destroy();
    assert.equal(client.listenerCount(Events.InteractionCreate), 0);
});
