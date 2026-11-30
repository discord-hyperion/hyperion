import assert from "node:assert/strict";
import { test } from "node:test";
import { ContainerBuilder } from "@discordjs/builders";
import { InteractionDispatcher } from "@hyperion-js/core";
import { MessageFlags } from "discord.js";
import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

test("JSX layout command replies with a private layout message", async t => {
    const root = await createDevRoot(
        t,
        "layout",
        [
            ["commands/[jsx]/index.ts", "commands/[jsx]/index.ts"],
            ["commands/[jsx]/layout.tsx", "commands/[jsx]/layout.tsx"],
        ],
        { inPackage: true },
    );

    const client = await createDevClient(t, root);
    await client.commands.load(root);

    const avatar = "https://cdn.example.com/avatar.png";
    const fixture = createChatInputInteraction({
        commandName: "jsx",
        options: {
            getSubcommand: () => "layout",
            getSubcommandGroup: () => null,
        },
        user: {
            id: "caller",
            username: "Caller",
            displayAvatarURL: () => avatar,
        },
    });
    await new InteractionDispatcher(client).dispatch(fixture.interaction);

    const payload = fixture.reply.mock.calls[0]?.arguments[0] as {
        flags: number;
        components: ContainerBuilder[];
        content?: string;
    };
    assert.equal(
        payload.flags,
        MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
    );
    assert.equal(payload.content, undefined);
    assert.equal(payload.components.length, 1);
    assert.ok(payload.components[0] instanceof ContainerBuilder);

    const json = JSON.stringify(payload.components[0]?.toJSON());
    assert.match(json, /## Hello, Caller/);
    assert.match(json, /avatar\.png/);
});
