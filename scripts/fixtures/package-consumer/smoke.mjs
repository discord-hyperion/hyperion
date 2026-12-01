import assert from "node:assert/strict";
import {
    CommandRegistry,
    defineButton,
    defineModal,
    HyperionClient,
} from "@hyperion-js/core";
import {
    ButtonStyle,
    Client,
    ComponentType,
    Events,
    TextInputStyle,
} from "discord.js";

const ExampleButton = defineButton({
    template: {
        type: ComponentType.Button,
        style: ButtonStyle.Primary,
        customId: "button",
        label: "Button",
    },
    run: async () => {},
});
const ExampleModal = defineModal({
    template: {
        customId: "modal",
        title: "Modal",
        components: [
            {
                type: ComponentType.Label,
                label: "Note",
                component: {
                    type: ComponentType.TextInput,
                    customId: "note",
                    style: TextInputStyle.Short,
                },
            },
        ],
    },
    run: async () => {},
});
assert.equal(ExampleButton.customId, "button");
assert.equal(ExampleModal.customId, "modal");
assert.ok(HyperionClient.prototype instanceof Client);
const registry = new CommandRegistry();
await registry.load(new URL("./handlers/", import.meta.url));
const command = registry.resolve("ping");
assert.equal(typeof command?.run, "function");
assert.equal(command.command.name, "ping");
console.log(
    "public imports, discovered Command, command/button/modal declarations, Discord Client identity: PASS",
);

const client = await HyperionClient.create({
    name: "Consumer",
    root: new URL("./handlers/", import.meta.url),
    discord: { intents: [] },
    logging: false,
});

try {
    const calls = [];
    client.on("consumer:event", (label, count) => calls.push([label, count]));
    client.emit(Events.Invalidated);
    await client.waitForAllListenersToComplete();
    assert.deepEqual(calls, [
        ["first", 0],
        ["second", 0],
    ]);
    assert.equal(client.events.size, 2);
    await client.events.load();
    assert.equal(client.listenerCount(Events.Invalidated), 1);
} finally {
    await client.destroy();
}
assert.equal(client.listenerCount(Events.Invalidated), 0);
console.log(
    "public event exports, discovery, ordered execution, reload and cleanup: PASS",
);
