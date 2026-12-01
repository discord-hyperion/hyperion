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

        const replies: unknown[] = [];

        await handler.run({
            client,
            logger: client.logger,
            interaction: fixture.interaction,
            reply: async payload => {
                replies.push(payload);

                return { id: "msg-1" } as never;
            },
            options: {} as never,
            input: [issues, undefined],
        });

        assert.deepEqual(replies, [
            "Name is required\nDeadline must be a timestamp",
        ]);
    });
}
