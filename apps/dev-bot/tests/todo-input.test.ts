import assert from "node:assert/strict";
import { test } from "node:test";
import { HyperionClient } from "@hyperion-js/core";
import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import CreateTodo from "../src/commands/[todo]/create.ts";
import GetTodo from "../src/commands/[todo]/get.ts";

for (const [name, handler] of [
    ["create", CreateTodo],
    ["get", GetTodo],
] as const) {
    test(`todo ${name} displays issue messages instead of object coercions`, async t => {
        const client = await HyperionClient.create({
            name: "TodoTest",
            discord: { intents: [] },
            logging: { level: "silent", progress: false },
        });

        t.after(() => client.destroy());
        const fixture = createChatInputInteraction({
            deferred: true,
            ephemeral: true,
        });
        const issues = [
            { message: "Name is required", path: ["name"] },
            { message: "Deadline must be a timestamp", path: ["deadline"] },
        ];

        await handler.run({
            client,
            logger: client.logger,
            interaction: fixture.interaction,
            input: [issues, undefined],
        });

        assert.equal(fixture.editReply.mock.callCount(), 1);
        assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
            content: "Name is required\nDeadline must be a timestamp",
        });
    });
}
