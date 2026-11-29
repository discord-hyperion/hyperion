import assert from "node:assert/strict";
import { test } from "node:test";
import { EmbedBuilder } from "@discordjs/builders";
import { Events } from "discord.js";
import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

test("discovers the TSX demo and sends a native JSX embed through interaction dispatch", async t => {
    const root = await createDevRoot(
        t,
        "jsx",
        [
            ["commands/[jsx]/index.ts", "commands/[jsx]/index.ts"],
            ["commands/[jsx]/embed.tsx", "commands/[jsx]/embed.tsx"],
        ],
        { inPackage: true },
    );

    const client = await createDevClient(t, root);
    await client.commands.load(root);

    const fixture = createChatInputInteraction({
        id: "jsx-test",
        commandName: "jsx",
        options: {
            getSubcommand: () => "embed",
            getSubcommandGroup: () => null,
        },
        user: { id: "test-user" },
    });
    client.emit(Events.InteractionCreate, fixture.interaction);
    await client.waitForAllListenersToComplete();

    assert.equal(fixture.reply.mock.callCount(), 1);
    const payload = fixture.reply.mock.calls[0]?.arguments[0];
    assert.ok(payload && typeof payload === "object" && "embeds" in payload);
    assert.ok(Array.isArray(payload.embeds));
    const embed: unknown = payload.embeds[0];
    assert.ok(embed instanceof EmbedBuilder);
    assert.equal(embed.toJSON().title, "Todo preview");
    assert.match(embed.toJSON().description ?? "", /\*\*Review JSX embeds\*\*/);
});
