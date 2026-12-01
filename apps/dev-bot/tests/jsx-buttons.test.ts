import assert from "node:assert/strict";
import { test } from "node:test";
import { InteractionDispatcher } from "@hyperion-js/core";
import {
    type APIActionRowComponent,
    type APIButtonComponentWithCustomId,
    type APIComponentInMessageActionRow,
    ComponentType,
} from "discord.js";
import {
    createButtonInteraction,
    createChatInputInteraction,
} from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

test("JSX buttons preserve API data, personalized disabled state, and existing exact-ID routing", async t => {
    const root = await createDevRoot(
        t,
        "buttons",
        [
            ["commands/[jsx]/index.ts", "commands/[jsx]/index.ts"],
            ["commands/[jsx]/buttons.tsx", "commands/[jsx]/buttons.tsx"],
            ["buttons/refresh.tsx", "buttons/jsx-refresh.tsx"],
        ],
        { inPackage: true },
    );

    const client = await createDevClient(t, root);
    await client.commands.load(root);
    const dispatcher = new InteractionDispatcher(client);
    const handler = client.buttons.get("jsx.refresh");
    assert.ok(handler?.template);
    const template = structuredClone(handler.template);

    for (const disabled of [false, true]) {
        const fixture = createChatInputInteraction({
            commandName: "jsx",
            options: {
                getSubcommand: () => "buttons",
                getSubcommandGroup: () => null,
                getBoolean: () => disabled,
            },
        });
        await dispatcher.dispatch(fixture.interaction);
        const payload = fixture.reply.mock.calls[0]?.arguments[0];
        assert.ok(
            payload &&
                typeof payload === "object" &&
                "components" in payload &&
                Array.isArray(payload.components),
        );
        const row = payload
            .components[0] as APIActionRowComponent<APIComponentInMessageActionRow>;
        assert.equal(row.type, ComponentType.ActionRow);
        const button = row.components[0] as APIButtonComponentWithCustomId;
        assert.equal(button.type, ComponentType.Button);
        assert.equal(button.disabled, disabled);
        assert.notEqual(button, handler.template);
    }
    assert.deepEqual(handler.template, template);
    const click = createButtonInteraction({ customId: "jsx.refresh" });
    await dispatcher.dispatch(click.interaction);
    assert.deepEqual(click.update.mock.calls[0]?.arguments[0], {
        content: "JSX button handled through the existing button registry.",
    });
    const unmatched = createButtonInteraction({
        customId: "jsx.refresh:other",
    });
    await dispatcher.dispatch(unmatched.interaction);
    assert.equal(unmatched.update.mock.callCount(), 0);
    assert.equal(unmatched.reply.mock.callCount(), 0);
});
