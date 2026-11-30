import assert from "node:assert/strict";
import { test } from "node:test";
import { Events, REST } from "discord.js";

import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

const createInteraction = (
    state: { deferred?: boolean; replied?: boolean } = {},
) =>
    createChatInputInteraction({
        id: "test-interaction",
        user: { id: "test-owner" },
        commandName: "ping",
        ...state,
    });

test("filesystem-loaded ping runs through the client's interaction listener", async t => {
    const root = await createDevRoot(t, "ping", [
        ["commands/ping.mjs", "commands/ping.ts"],
    ]);

    t.mock.method(REST.prototype, "get", async () => []);
    const put = t.mock.method(REST.prototype, "put", async () => []);

    const client = await createDevClient(t, root, {
        commands: {
            applicationId: "123",
            token: "test-token",
            guildIds: ["456"],
        },
    });

    t.mock.method(client, "getOwnerId", async () => "test-owner");
    assert.equal(put.mock.callCount(), 1);
    assert.equal(client.listenerCount(Events.InteractionCreate), 1);

    const fixture = createInteraction();
    client.emit(Events.InteractionCreate, fixture.interaction);
    await client.waitForAllListenersToComplete();

    assert.equal(fixture.reply.mock.callCount(), 1);
    assert.deepEqual(fixture.reply.mock.calls[0]?.arguments[0], {
        content: "Pong!",
        withResponse: true,
    });
    assert.equal(fixture.deferReply.mock.callCount(), 0);
    assert.equal(client.isReady(), false);
});
