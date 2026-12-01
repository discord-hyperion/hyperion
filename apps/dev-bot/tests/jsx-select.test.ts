import assert from "node:assert/strict";
import { test } from "node:test";
import { InteractionDispatcher } from "@hyperion-js/core";
import {
    type APIActionRowComponent,
    type APIComponentInMessageActionRow,
    type APIStringSelectComponent,
    ComponentType,
} from "discord.js";
import {
    createChatInputInteraction,
    createSelectInteraction,
} from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

test("JSX string selects preserve API data, personalized defaults, and exact-ID/type dispatch", async t => {
    const root = await createDevRoot(
        t,
        "select",
        [
            ["commands/[jsx]/index.ts", "commands/[jsx]/index.ts"],
            ["commands/[jsx]/select.tsx", "commands/[jsx]/select.tsx"],
            ["select-menus/priority.tsx", "select-menus/jsx-priority.tsx"],
        ],
        { inPackage: true },
    );

    const client = await createDevClient(t, root);
    await client.commands.load(root);
    const handler = client.selectMenus.get("jsx.priority");
    assert.ok(handler?.template);
    const template = structuredClone(handler.template);
    const dispatcher = new InteractionDispatcher(client);

    for (const priority of ["low", "high"]) {
        const fixture = createChatInputInteraction({
            commandName: "jsx",
            options: {
                getSubcommand: () => "select",
                getSubcommandGroup: () => null,
                getString: () => priority,
                getBoolean: () => false,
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
        const menu = row.components[0] as APIStringSelectComponent;
        assert.equal(menu.type, ComponentType.StringSelect);
        assert.notEqual(menu, handler.template);
        assert.equal(menu.disabled, false);
        assert.deepEqual(
            menu.options
                .filter(option => option.default)
                .map(option => option.value),
            [priority],
        );
    }
    assert.deepEqual(handler.template, template);

    for (const values of [["high"], []]) {
        const fixture = createSelectInteraction(ComponentType.StringSelect, {
            customId: "jsx.priority",
            values,
        });
        await dispatcher.dispatch(fixture.interaction);
        assert.deepEqual(fixture.update.mock.calls[0]?.arguments[0], {
            content: `Selected priority: ${values.join(", ") || "None"}. This demo does not store selections.`,
            allowedMentions: { parse: [] },
        });
    }
    const unmatched = createSelectInteraction(ComponentType.StringSelect, {
        customId: "jsx.priority:other",
        values: ["high"],
    });
    const wrongType = createSelectInteraction(ComponentType.UserSelect, {
        customId: "jsx.priority",
        values: [],
    });
    await dispatcher.dispatch(unmatched.interaction);
    await dispatcher.dispatch(wrongType.interaction);
    assert.equal(unmatched.update.mock.callCount(), 0);
    assert.equal(unmatched.reply.mock.callCount(), 0);
    assert.equal(wrongType.update.mock.callCount(), 0);
    assert.deepEqual(handler.template, template);
});
