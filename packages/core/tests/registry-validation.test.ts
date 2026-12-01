import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
    ButtonRegistry,
    ModalRegistry,
    SelectMenuRegistry,
} from "../src/index.ts";
import { createTempRoot } from "./support/temp-root.ts";

const library = new URL("../src/index.ts", import.meta.url).href;
const discord = import.meta.resolve("discord.js");

for (const { folder, define, Registry, invalid, valid } of [
    {
        folder: "buttons",
        define: "defineButton",
        Registry: ButtonRegistry,
        // An 81-character label fails Discord's button validation.
        invalid:
            '{ type: ComponentType.Button, style: ButtonStyle.Primary, customId: "handler", label: "x".repeat(81) }',
        valid: '{ type: ComponentType.Button, style: ButtonStyle.Primary, customId: "handler", label: "OK" }',
    },
    {
        folder: "select-menus",
        define: "defineSelectMenu",
        Registry: SelectMenuRegistry,
        invalid:
            '{ type: ComponentType.StringSelect, customId: "handler", placeholder: "x".repeat(151), options: [{ label: "Test", value: "test" }] }',
        valid: '{ type: ComponentType.StringSelect, customId: "handler", placeholder: "Pick", options: [{ label: "Test", value: "test" }] }',
    },
    {
        folder: "modals",
        define: "defineModal",
        Registry: ModalRegistry,
        invalid:
            '{ customId: "handler", title: "x".repeat(46), components: [{ type: ComponentType.Label, label: "Input", component: { type: ComponentType.TextInput, customId: "field", style: TextInputStyle.Short } }] }',
        valid: '{ customId: "handler", title: "Form", components: [{ type: ComponentType.Label, label: "Input", component: { type: ComponentType.TextInput, customId: "field", style: TextInputStyle.Short } }] }',
    },
]) {
    test(`${folder} validate templates eagerly on discovery`, async t => {
        const root = await createTempRoot(t, "hyperion-validation-");
        const directory = path.join(root, "src", folder);
        await mkdir(directory, { recursive: true });

        await writeFile(
            path.join(directory, "handler.mjs"),
            `
import { ${define} } from ${JSON.stringify(library)};
import { ButtonStyle, ComponentType, TextInputStyle } from ${JSON.stringify(discord)};
export default ${define}({ template: ${invalid}, async run() {} });`,
        );

        const registry = new Registry();

        await assert.rejects(registry.load(root), error => {
            assert.ok(error instanceof Error);
            assert.ok(error.cause instanceof Error);
            assert.match(error.message, /handler\.mjs/);

            return true;
        });

        assert.equal(registry.size, 0);

        const validRoot = await createTempRoot(t, "hyperion-validation-ok-");
        const validDirectory = path.join(validRoot, "src", folder);
        await mkdir(validDirectory, { recursive: true });

        await writeFile(
            path.join(validDirectory, "handler.mjs"),
            `
import { ${define} } from ${JSON.stringify(library)};
import { ButtonStyle, ComponentType, TextInputStyle } from ${JSON.stringify(discord)};
export default ${define}({ template: ${valid}, async run() {} });`,
        );

        await registry.load(validRoot);
        assert.equal(registry.size, 1);
        assert.ok(registry.has("handler"));
    });
}
