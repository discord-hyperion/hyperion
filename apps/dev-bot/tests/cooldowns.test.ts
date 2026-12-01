import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { InteractionDispatcher } from "@hyperion-js/core";
import { MessageFlags } from "discord.js";
import { createChatInputInteraction } from "../../../tests/fixtures/interactions.ts";
import { createDevClient, createDevRoot } from "./support/dev-root.ts";

const setup = async (t: TestContext) => {
    const root = await createDevRoot(
        t,
        "cooldown",
        ["index", "guard", "sqlite"].map(
            name =>
                [
                    `commands/[cooldown]/${name}.mjs`,
                    `commands/[cooldown]/${name}.ts`,
                ] as const,
        ),
    );

    const client = await createDevClient(t, root);
    await client.commands.load(root);
    t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });

    const dispatcher = new InteractionDispatcher(client);
    const run = async (subcommand: string, userId: string) => {
        const fixture = createChatInputInteraction({
            commandName: "cooldown",
            options: {
                getSubcommand: () => subcommand,
                getSubcommandGroup: () => null,
            },
            user: { id: userId },
        });

        await dispatcher.dispatch(fixture.interaction);

        return fixture.reply.mock.calls[0]?.arguments[0];
    };

    return { run, tick: (ms: number) => t.mock.timers.tick(ms) };
};

test("/cooldown guard rejects a second run within 10 seconds", async t => {
    const { run, tick } = await setup(t);
    // Public: no Ephemeral flag.
    const done = {
        content:
            "Done. Run it again within 10 seconds and the guard stops you.",
        withResponse: true,
    };

    assert.deepEqual(await run("guard", "guard-user"), done);
    assert.deepEqual(await run("guard", "guard-user"), {
        content: "Please wait before using this interaction again.",
        flags: MessageFlags.Ephemeral,
    });
    assert.deepEqual(await run("guard", "someone-else"), done);
    tick(10_000);

    assert.deepEqual(await run("guard", "guard-user"), done);
});

test("/cooldown sqlite stores the cooldown and says when it ends", async t => {
    const { run, tick } = await setup(t);
    // Public: no Ephemeral flag.
    const done = {
        content: "Done. Run it again within 10 seconds and SQLite remembers.",
        withResponse: true,
    };

    assert.deepEqual(await run("sqlite", "sqlite-user"), done);
    tick(4_000);

    assert.deepEqual(await run("sqlite", "sqlite-user"), {
        content: "Slow down! Try again <t:1010:R>.",
        flags: MessageFlags.Ephemeral,
        withResponse: true,
    });
    tick(6_000);

    assert.deepEqual(await run("sqlite", "sqlite-user"), done);
});
