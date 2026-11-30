import assert from "node:assert/strict";
import { test } from "node:test";
import { HyperionClient, InteractionDispatcher } from "@hyperion-js/core";
import { ApplicationCommandOptionType } from "discord.js";
import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import { todos } from "../src/database.ts";

test("todo get replies with the stored todo, or says none matches", async t => {
    const root = new URL("../", import.meta.url);

    const client = await HyperionClient.create({
        name: "TodoTest",
        root,
        discord: { intents: [] },
        logging: { level: "silent", progress: false },
    });

    t.after(() => client.destroy());
    await client.commands.load(root);
    const dispatcher = new InteractionDispatcher(client);
    todos.set({
        id: "ab12",
        title: "Ship SQLite",
        description: null,
        deadline: "2026-11-30T00:00:00.000Z",
    });

    for (const [id, content] of [
        ["ab12", "Ship SQLite, due 2026-11-30T00:00:00.000Z"],
        ["zz99", "No todo has that ID."],
    ] as const) {
        const fixture = createChatInputInteraction({
            commandName: "todo",
            options: {
                getSubcommand: () => "get",
                getSubcommandGroup: () => null,
                get: name =>
                    name === "id"
                        ? {
                              name: "id",
                              type: ApplicationCommandOptionType.String,
                              value: id,
                          }
                        : null,
            },
        });

        await dispatcher.dispatch(fixture.interaction);

        assert.equal(fixture.deferReply.mock.callCount(), 1);
        assert.deepEqual(fixture.editReply.mock.calls[0]?.arguments[0], {
            content,
            allowedMentions: { parse: [] },
        });
    }
});
