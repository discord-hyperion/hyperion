import assert from "node:assert/strict";
import { test } from "node:test";
import {
    ApplicationCommandOptionType,
    type Attachment,
    ButtonStyle,
    ChannelType,
    Collection,
    ComponentType,
    TextInputStyle,
    type User,
} from "discord.js";
import * as v from "valibot";
import {
    createAutocompleteInteraction,
    createChatInputInteraction,
    createModalInteraction,
    createSelectInteraction,
} from "../../../tests/fixtures/interactions.ts";
import {
    defineButton,
    defineCommand,
    defineModal,
    defineParams,
    defineParentCommand,
    defineSelectMenu,
    defineSubcommand,
    defineSubcommandGroup,
} from "../src/index.ts";
import { createHandlerRoot, writeHandler } from "./support/temp-root.ts";
import { createTestClient } from "./support/test-client.ts";

const coreModule = JSON.stringify(
    new URL("../src/index.ts", import.meta.url).href,
);
const discordModule = JSON.stringify(import.meta.resolve("discord.js"));
const valibotModule = JSON.stringify(import.meta.resolve("valibot"));

test("command ctx.options extracts primitives, choices, and resolved entities before guards", async t => {
    const { client, dispatcher } = await createTestClient(t);
    const seen: Record<string, unknown> = {};
    const user = { id: "u-1", username: "alice" } as unknown as User;
    const channel = { id: "c-1", type: ChannelType.GuildText };
    const role = { id: "r-1", name: "admin" };
    const mentionable = { id: "m-1" };
    const attachment = { id: "a-1", name: "doc.pdf" } as unknown as Attachment;

    const command = defineCommand({
        command: {
            name: "inspect",
            description: "Inspect options",
            options: [
                {
                    name: "query",
                    description: "Query",
                    type: ApplicationCommandOptionType.String,
                    required: true,
                },
                {
                    name: "count",
                    description: "Count",
                    type: ApplicationCommandOptionType.Integer,
                },
                {
                    name: "flag",
                    description: "Flag",
                    type: ApplicationCommandOptionType.Boolean,
                    required: true,
                },
                {
                    name: "user",
                    description: "User",
                    type: ApplicationCommandOptionType.User,
                    required: true,
                },
                {
                    name: "channel",
                    description: "Channel",
                    type: ApplicationCommandOptionType.Channel,
                },
                {
                    name: "role",
                    description: "Role",
                    type: ApplicationCommandOptionType.Role,
                },
                {
                    name: "target",
                    description: "Mentionable",
                    type: ApplicationCommandOptionType.Mentionable,
                },
                {
                    name: "file",
                    description: "File",
                    type: ApplicationCommandOptionType.Attachment,
                    required: true,
                },
            ],
        },
        run: ctx => {
            Object.assign(seen, ctx.options);
        },
    });

    client.commands.set("inspect", command);

    const fixture = createChatInputInteraction({
        commandName: "inspect",
        options: {
            getString: (name: string) => (name === "query" ? "hello" : null),
            getInteger: () => null,
            getBoolean: (name: string) => (name === "flag" ? true : null),
            getUser: (name: string) => (name === "user" ? user : null),
            getChannel: (name: string) => (name === "channel" ? channel : null),
            getRole: (name: string) => (name === "role" ? role : null),
            getMentionable: (name: string) =>
                name === "target" ? mentionable : null,
            getAttachment: (name: string) =>
                name === "file" ? attachment : null,
        } as never,
    });

    await dispatcher.dispatch(fixture.interaction);

    assert.equal(seen.query, "hello");
    assert.equal(seen.count, undefined);
    assert.equal(seen.flag, true);
    assert.equal(seen.user, user);
    assert.equal(seen.channel, channel);
    assert.equal(seen.role, role);
    assert.equal(seen.target, mentionable);
    assert.equal(seen.file, attachment);
});

test("autocomplete receives ctx.focused and partial ctx.options", async t => {
    const { client, dispatcher } = await createTestClient(t);
    let captured: { focused?: unknown; options?: unknown } = {};

    const command = defineCommand({
        command: {
            name: "search",
            description: "Search",
            options: [
                {
                    name: "query",
                    description: "Query",
                    type: ApplicationCommandOptionType.String,
                    required: true,
                    autocomplete: true,
                },
                {
                    name: "author",
                    description: "Author",
                    type: ApplicationCommandOptionType.User,
                },
            ],
        },
        autocomplete: async ctx => {
            captured = { focused: ctx.focused, options: ctx.options };
            await ctx.interaction.respond([]);
        },
        run: () => {},
    });

    client.commands.set("search", command);

    const fixture = createAutocompleteInteraction({
        commandName: "search",
        options: {
            getFocused: () => ({
                focused: true,
                name: "query",
                type: ApplicationCommandOptionType.String,
                value: "hel",
            }),
            getString: (name: string) => (name === "query" ? "hel" : null),
            get: (name: string) =>
                name === "author"
                    ? {
                          name: "author",
                          type: ApplicationCommandOptionType.User,
                          value: "123456",
                      }
                    : null,
        } as never,
    });

    await dispatcher.dispatch(fixture.interaction);

    assert.deepEqual(captured.focused, {
        focused: true,
        name: "query",
        type: ApplicationCommandOptionType.String,
        value: "hel",
    });
    assert.deepEqual(captured.options, {
        query: "hel",
        author: "123456",
    });
});

test("select menus infer componentType from template, expose ctx.values on camelCase string selects only", async t => {
    const { client, dispatcher } = await createTestClient(t);
    let camelValues: unknown;
    let rawHasValues = false;

    const camel = defineSelectMenu({
        template: {
            type: ComponentType.StringSelect,
            customId: "colour",
            options: [
                { label: "Red", value: "red" },
                { label: "Blue", value: "blue" },
            ],
        },
        run: ctx => {
            camelValues = ctx.values;
        },
    });
    const raw = defineSelectMenu({
        template: {
            type: ComponentType.StringSelect,
            custom_id: "raw.colour",
            options: [{ label: "Red", value: "red" }],
        },
        run: ctx => {
            rawHasValues = "values" in ctx;
        },
    });

    assert.equal(camel.componentType, ComponentType.StringSelect);
    assert.equal(raw.componentType, ComponentType.StringSelect);

    client.selectMenus.set("colour", camel);
    client.selectMenus.set("raw.colour", raw);

    await dispatcher.dispatch(
        createSelectInteraction(ComponentType.StringSelect, {
            customId: "colour",
            values: ["blue"],
        }).interaction,
    );

    await dispatcher.dispatch(
        createSelectInteraction(ComponentType.StringSelect, {
            customId: "raw.colour",
            values: ["red"],
        }).interaction,
    );

    assert.deepEqual(camelValues, ["blue"]);
    assert.equal(rawHasValues, false);
});

test("modal ctx.values extracts all control kinds for camelCase templates and omits values for raw API templates", async t => {
    const { client, dispatcher } = await createTestClient(t);
    let captured: Record<string, unknown> | undefined;
    let rawHasValues = false;
    const attachment = { id: "att-1", name: "photo.png" } as Attachment;

    const camel = defineModal({
        template: {
            customId: "form.camel",
            title: "Form",
            components: [
                {
                    type: ComponentType.Label,
                    label: "Title",
                    component: {
                        type: ComponentType.TextInput,
                        customId: "title",
                        style: TextInputStyle.Short,
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Severity",
                    component: {
                        type: ComponentType.RadioGroup,
                        customId: "severity",
                        options: [
                            { label: "Low", value: "low" },
                            { label: "High", value: "high" },
                        ],
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Tags",
                    component: {
                        type: ComponentType.CheckboxGroup,
                        customId: "tags",
                        options: [
                            { label: "Bug", value: "bug" },
                            { label: "Docs", value: "docs" },
                        ],
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Urgent",
                    component: {
                        type: ComponentType.Checkbox,
                        customId: "urgent",
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Files",
                    component: {
                        type: ComponentType.FileUpload,
                        customId: "files",
                    },
                },
            ],
        },
        run: ctx => {
            captured = { ...ctx.values };
        },
    });
    const raw = defineModal({
        template: {
            custom_id: "form.raw",
            title: "Raw",
            components: [
                {
                    type: ComponentType.Label,
                    label: "Title",
                    component: {
                        type: ComponentType.TextInput,
                        custom_id: "title",
                        style: TextInputStyle.Short,
                    },
                },
            ],
        },
        run: ctx => {
            rawHasValues = "values" in ctx;
        },
    });

    client.modals.set("form.camel", camel);
    client.modals.set("form.raw", raw);

    const files = new Collection<string, Attachment>([
        [attachment.id, attachment],
    ]);

    await dispatcher.dispatch(
        createModalInteraction({
            customId: "form.camel",
            components: {
                data: [
                    {
                        id: 1,
                        type: ComponentType.Label,
                        component: {
                            id: 2,
                            type: ComponentType.TextInput,
                            customId: "title",
                            value: "Fix bug",
                        },
                    },
                    {
                        id: 3,
                        type: ComponentType.Label,
                        component: {
                            id: 4,
                            type: ComponentType.RadioGroup,
                            customId: "severity",
                            value: "high",
                        },
                    },
                    {
                        id: 5,
                        type: ComponentType.Label,
                        component: {
                            id: 6,
                            type: ComponentType.CheckboxGroup,
                            customId: "tags",
                            values: ["bug"],
                        },
                    },
                    {
                        id: 7,
                        type: ComponentType.Label,
                        component: {
                            id: 8,
                            type: ComponentType.Checkbox,
                            customId: "urgent",
                            value: true,
                        },
                    },
                    {
                        id: 9,
                        type: ComponentType.Label,
                        component: {
                            id: 10,
                            type: ComponentType.FileUpload,
                            customId: "files",
                            values: ["att-1"],
                            attachments: files,
                        },
                    },
                ],
            },
        }).interaction,
    );

    await dispatcher.dispatch(
        createModalInteraction({ customId: "form.raw" }).interaction,
    );

    assert.deepEqual(captured, {
        title: "Fix bug",
        severity: "high",
        tags: ["bug"],
        urgent: true,
        files: [attachment],
    });
    assert.equal(rawHasValues, false);
});

test("rejects builders, params templates with customId, and select componentType alongside template", () => {
    const fakeBuilder = { toJSON: () => ({ name: "ping" }) };
    const params = defineParams({
        id: "ticket.close",
        keys: ["id"],
        schema: v.object({ id: v.string() }),
    });

    assert.throws(
        () => defineCommand({ command: fakeBuilder as never, run: () => {} }),
        /not a builder/,
    );
    assert.throws(
        () =>
            defineSubcommand({ command: fakeBuilder as never, run: () => {} }),
        /not a builder/,
    );
    assert.throws(
        () => defineParentCommand({ command: fakeBuilder as never }),
        /not a builder/,
    );
    assert.throws(
        () => defineSubcommandGroup({ command: fakeBuilder as never }),
        /not a builder/,
    );
    assert.throws(
        () => defineButton({ template: fakeBuilder as never, run: () => {} }),
        /not a builder/,
    );
    assert.throws(
        () =>
            defineButton({
                params,
                template: {
                    type: ComponentType.Button,
                    customId: "ticket.close",
                    style: ButtonStyle.Danger,
                    label: "Close",
                } as never,
                run: () => {},
            }),
        /omit customId/,
    );
    assert.throws(
        () =>
            defineSelectMenu({
                componentType: ComponentType.StringSelect,
                template: {
                    type: ComponentType.StringSelect,
                    customId: "x",
                    options: [{ label: "A", value: "a" }],
                },
                run: () => {},
            } as never),
        /remove componentType/,
    );
});

test("discovery validates standalone commands eagerly and build() returns normalized API copies", async t => {
    const { root: cmdRoot, directory: cmdDir } = await createHandlerRoot(
        t,
        "hyperion-bad-cmd-",
        "commands",
    );

    await writeHandler(
        cmdDir,
        `import { defineCommand } from ${coreModule};
export default defineCommand({
    command: { name: "INVALID NAME", description: "Bad" },
    run: () => {},
});`,
        "bad",
    );

    const { client: cmdClient } = await createTestClient(t);

    await assert.rejects(
        () => cmdClient.commands.load(cmdRoot),
        /lowercase|command name/i,
    );

    const { root: btnRoot, directory: btnDir } = await createHandlerRoot(
        t,
        "hyperion-btn-build-",
        "buttons",
    );

    await writeHandler(
        btnDir,
        `import { defineButton, defineParams } from ${coreModule};
import { ButtonStyle, ComponentType } from ${discordModule};
import * as v from ${valibotModule};
export const closeParams = defineParams({
    id: "ticket.close",
    keys: ["id"],
    schema: v.object({ id: v.string() }),
});
export default defineButton({
    params: closeParams,
    template: {
        type: ComponentType.Button,
        style: ButtonStyle.Danger,
        label: "Close",
    },
    run: () => {},
});`,
        "close",
    );

    const { client: btnClient } = await createTestClient(t);
    await btnClient.buttons.load(btnRoot);

    const params = defineParams({
        id: "ticket.close",
        keys: ["id"],
        schema: v.object({ id: v.string() }),
    });
    const first = btnClient.buttons.build(params, { id: "42" });
    const second = btnClient.buttons.build(params, { id: "99" });

    assert.deepEqual(first, {
        type: ComponentType.Button,
        style: ButtonStyle.Danger,
        label: "Close",
        custom_id: "ticket.close:42",
    });
    assert.equal(second.custom_id, "ticket.close:99");
    first.disabled = true;
    assert.equal(second.disabled, undefined);
});
