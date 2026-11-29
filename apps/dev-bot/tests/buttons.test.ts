import assert from "node:assert/strict";
import { test } from "node:test";
import { InteractionDispatcher } from "@hyperion-js/core";
import { MessageFlags, type User } from "discord.js";

import {
    createButtonInteraction,
    createChatInputInteraction,
} from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

const interaction = () =>
    createButtonInteraction({
        id: "click-owner",
        customId: "refresh",
        guildId: "test-guild",
        user: { id: "owner" },
        message: {
            id: "test-message",
            interactionMetadata: { user: { id: "owner" } },
        },
    });

test("development profile command and button complete the async refresh flow", async t => {
    const root = await createDevRoot(t, "profile", [
        ["commands/profile.mjs", "commands/(components)/profile.ts"],
        ["buttons/refresh-profile.mjs", "buttons/refresh-profile.ts"],
    ]);

    const client = await createDevClient(t, root);
    t.mock.method(client, "getOwnerId", async () => "owner");
    await client.commands.load(root);
    const fetch = t.mock.method(
        client.users,
        "fetch",
        async () => ({ username: "Refreshed user" }) as User,
    );
    const dispatcher = new InteractionDispatcher(client);
    const { interaction: commandInteraction, reply } =
        createChatInputInteraction({
            id: "profile-command",
            commandName: "profile",
            user: { id: "owner" },
        });
    await dispatcher.dispatch(commandInteraction);
    assert.equal(reply.mock.callCount(), 1);
    const payload = reply.mock.calls[0]?.arguments[0] as {
        flags: number;
        components: { toJSON(): unknown }[];
    };
    assert.equal(payload.flags, MessageFlags.Ephemeral);
    assert.match(
        JSON.stringify(payload.components[0]?.toJSON()),
        /profile.refresh/,
    );

    const button = client.buttons.get("profile.refresh");
    const template = button?.builder?.toJSON(false);
    const fixture = interaction();
    Object.assign(fixture.interaction, { customId: "profile.refresh" });
    await dispatcher.dispatch(fixture.interaction);
    assert.equal(fetch.mock.callCount(), 1);
    assert.deepEqual(fetch.mock.calls[0]?.arguments, [
        "owner",
        { force: true },
    ]);
    const edited = fixture.editReply.mock.calls[0]?.arguments[0] as {
        content: string;
    };
    assert.equal(edited.content, "Profile refreshed: Refreshed user");
    assert.equal(fixture.reply.mock.callCount(), 0);
    assert.equal(fixture.followUp.mock.callCount(), 0);
    assert.deepEqual(button?.builder?.toJSON(false), template);
});
