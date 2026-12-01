import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { describe, mock, test } from "node:test";
import {
    ButtonStyle,
    ComponentType,
    MessageFlags,
    type ModalComponentResolver,
    TextInputStyle,
} from "discord.js";
import * as v from "valibot";
import {
    createButtonInteraction,
    createModalInteraction,
    createSelectInteraction,
} from "../../../tests/fixtures/interactions.ts";
import {
    type ButtonHandler,
    defineButton,
    defineModal,
    defineParams,
    defineSelectMenu,
    type ModalContext,
    type ModalHandler,
} from "../src/components/index.ts";
import { defineGuard, type Guard, paramOwner } from "../src/guards/index.ts";
import { defineInput } from "../src/index.ts";
import {
    ButtonRegistry,
    ModalRegistry,
    SelectMenuRegistry,
} from "../src/registries/index.ts";
import { modalKind } from "./support/component-kinds.ts";
import { createHandlerRoot, writeHandler } from "./support/temp-root.ts";
import { createTestClient } from "./support/test-client.ts";

const rename = defineParams({
    id: "ticket.rename",
    keys: ["ticketId", "owner"],
    schema: v.object({
        ticketId: v.pipe(v.string(), v.regex(/^[a-z0-9]{8}$/)),
        owner: v.string(),
    }),
});
const input = defineInput({
    schema: v.object({ title: v.pipe(v.string(), v.minLength(1)) }),
});

type RenameContext = ModalContext<{
    input: typeof input;
    params: typeof rename;
}>;
type Run = (ctx: RenameContext) => Promise<void>;

/** A form template; a params handler's template omits customId. */
const form = () =>
    ({
        title: "Rename ticket",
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
        ],
    }) as const;

const createRenameModal = (
    execute: Run,
    guards: readonly Guard<ModalContext<{ params: typeof rename }>>[] = [],
    options: {
        resolve?: (value: { title: string }, ctx: never) => unknown;
    } = {},
) =>
    defineModal({
        params: rename,
        template: form(),
        input: { ...input, ...options } as typeof input,
        guards,
        run: ctx => {
            return execute(ctx);
        },
    }) as unknown as ModalHandler;

type Submitted = ModalComponentResolver["data"][number];
const submission = (customId: string, title = "New title", user = "author") =>
    createModalInteraction({
        customId,
        user: { id: user },
        components: {
            data: [
                {
                    id: 1,
                    type: ComponentType.Label,
                    component: {
                        id: 2,
                        type: ComponentType.TextInput,
                        customId: "title",
                        value: title,
                    },
                } satisfies Submitted,
            ],
        },
    });

const ticket = { ticketId: "a1b2c3d4", owner: "author" };

describe("modal params dispatch", () => {
    test("guards see params, then input runs and the handler sees both", async t => {
        const { client, dispatcher, records } = await createTestClient(t);
        const order: string[] = [];
        const seesParams = () =>
            defineGuard<ModalContext<{ params: typeof rename }>>({
                name: "SeesParams",
                description: "Denied",
                run: (ctx: ModalContext<{ params: typeof rename }>) => {
                    order.push("guard");
                    assert.deepEqual(ctx.params, [null, ticket]);
                    assert.equal("input" in ctx, false);

                    return true;
                },
            });
        const execute = mock.fn<Run>(async ctx => {
            order.push("handler");
            assert.deepEqual(ctx.params, [null, ticket]);
            assert.deepEqual(ctx.input, [null, { title: "New title" }]);
        });
        client.modals.routes.set(
            rename.id,
            createRenameModal(execute, [seesParams()]),
        );
        const fixture = submission(rename(ticket));
        await dispatcher.dispatch(fixture.interaction);

        assert.deepEqual(order, ["guard", "handler"]);
        assert.ok(records.find(record => record.event === "modal.completed"));
        assert.ok(!JSON.stringify(records).includes("a1b2c3d4"));
    });

    test("an input resolver receives the params-bearing context", async t => {
        const { client, dispatcher } = await createTestClient(t);
        const seen: unknown[] = [];
        const execute = mock.fn<Run>(async ctx => {
            assert.deepEqual(ctx.input, [null, "resolved"]);
        });
        client.modals.routes.set(
            rename.id,
            createRenameModal(execute, [], {
                resolve: (_value, ctx: never) => {
                    seen.push((ctx as RenameContext).params);

                    return "resolved";
                },
            }),
        );
        await dispatcher.dispatch(submission(rename(ticket)).interaction);

        assert.deepEqual(seen, [[null, ticket]]);
        assert.equal(execute.mock.callCount(), 1);
    });

    test("invalid params still run input, and the handler gets both tuples", async t => {
        const { client, dispatcher } = await createTestClient(t);
        const execute = mock.fn<Run>(async ctx => {
            const [paramIssues, params] = ctx.params;
            assert.ok(paramIssues);
            assert.equal(params, undefined);
            assert.deepEqual(ctx.input, [null, { title: "New title" }]);
        });
        client.modals.routes.set(rename.id, createRenameModal(execute));

        await dispatcher.dispatch(
            submission(rename({ ticketId: "NOT-VALID", owner: "author" }))
                .interaction,
        );

        assert.equal(execute.mock.callCount(), 1);
    });

    test("paramOwner rejects another user before input runs", async t => {
        const { client, dispatcher } = await createTestClient(t);
        const execute = mock.fn<Run>(async () => {});
        client.modals.routes.set(
            rename.id,
            createRenameModal(execute, [
                paramOwner("owner", "Only the author can rename it."),
            ]),
        );
        const fixture = submission(rename(ticket), "Hijack", "intruder");
        await dispatcher.dispatch(fixture.interaction);

        assert.equal(execute.mock.callCount(), 0);
        assert.deepEqual(fixture.reply.mock.calls[0]?.arguments[0], {
            content: "Only the author can rename it.",
            flags: MessageFlags.Ephemeral,
        });
    });

    test("literal IDs win, and wrong segment counts stay unmatched with a debug log", async t => {
        const { client, dispatcher, records } = await createTestClient(t);
        const execute = mock.fn<Run>(async () => {});
        client.modals.routes.set(rename.id, createRenameModal(execute));

        for (const customId of ["ticket.rename", "ticket.rename:a1b2c3d4"]) {
            const fixture = submission(customId);
            await dispatcher.dispatch(fixture.interaction);
            assert.equal(fixture.reply.mock.callCount(), 0);
        }

        assert.equal(execute.mock.callCount(), 0);
        const logged = records.filter(
            record => record.event === "modal.params.undecodable",
        );
        assert.deepEqual(
            logged.map(({ route, segments, expected }) => ({
                route,
                segments,
                expected,
            })),
            [
                { route: "ticket.rename", segments: 0, expected: 2 },
                { route: "ticket.rename", segments: 1, expected: 2 },
            ],
        );
        assert.ok(!JSON.stringify(logged).includes("a1b2c3d4"));
    });
});

describe("undecodable routes log for every kind", () => {
    const pick = defineParams({
        id: "pick",
        keys: ["owner"],
        schema: v.object({ owner: v.string() }),
    });

    test("buttons and select menus", async t => {
        const { client, dispatcher, records } = await createTestClient(t);
        client.buttons.routes.set(
            pick.id,
            defineButton({
                params: pick,
                run: async () => {},
            }) as unknown as ButtonHandler,
        );
        client.selectMenus.routes.set(
            pick.id,
            defineSelectMenu({
                componentType: ComponentType.UserSelect,
                params: pick,
                run: async () => {},
            }) as never,
        );

        await dispatcher.dispatch(
            createButtonInteraction({ customId: "pick" }).interaction,
        );

        await dispatcher.dispatch(
            createSelectInteraction(ComponentType.UserSelect, {
                customId: "pick:a:b",
            }).interaction,
        );

        assert.deepEqual(
            records
                .filter(record =>
                    String(record.event).endsWith(".params.undecodable"),
                )
                .map(({ event, segments }) => ({ event, segments })),
            [
                { event: "button.params.undecodable", segments: 0 },
                { event: "select-menu.params.undecodable", segments: 2 },
            ],
        );
    });
});

describe("modal params loading", () => {
    const source = (body: string) => `
        import { defineModal, defineParams } from ${JSON.stringify(new URL("../src/components/index.ts", import.meta.url).href)};
        import { ComponentType, TextInputStyle } from ${JSON.stringify(import.meta.resolve("discord.js"))};
        const params = defineParams({ id: "a.route", keys: [], schema: { "~standard": { version: 1, vendor: "test", validate: value => ({ value }) } } });
        export default defineModal({
            ...${body},
            async run() {},
        })
    `;

    test("routes load into routes, and collisions and customId templates fail", async t => {
        const { root, directory } = await createHandlerRoot(
            t,
            "hyperion-modal-params-",
            "modals",
        );

        const registry = new ModalRegistry();
        const params = await writeHandler(directory, source("{ params }"));
        await registry.load(root);
        const original = registry.routes.get("a.route");

        assert.ok(original);
        assert.equal(registry.size, 0);

        const cases: [string, string, RegExp][] = [
            [
                "duplicate",
                source("{ params }"),
                /Duplicate modal route "a\.route"/,
            ],
            [
                "literal",
                modalKind.source("a.route"),
                /Modal route "a\.route" collides with a literal custom ID/,
            ],
        ];

        for (const [name, contents, error] of cases) {
            const file = await writeHandler(directory, contents, name);

            await assert.rejects(registry.load(root), error);
            assert.equal(registry.routes.get("a.route"), original);

            await rm(file);
        }

        await rm(params);

        await writeHandler(
            directory,
            source(
                '{ params, template: { customId: "other", title: "T", components: [{ type: ComponentType.Label, label: "L", component: { type: ComponentType.TextInput, customId: "x", style: TextInputStyle.Short } }] } }',
            ),
        );

        await assert.rejects(registry.load(root), error => {
            assert.match(
                String((error as Error).cause),
                /params templates must omit customId/,
            );

            return true;
        });
    });

    test("a modal cannot declare both a customId and params", () => {
        assert.throws(
            () =>
                defineModal({
                    params: rename,
                    // @ts-expect-error Exercise runtime rejection for JavaScript callers.
                    customId: "x",
                    run: async () => {},
                }),
            /either a customId or params/,
        );
    });
});

describe("build(definition, values)", () => {
    const pick = defineParams({
        id: "pick",
        keys: ["owner"],
        schema: v.object({ owner: v.string() }),
    });
    const kinds = [
        {
            name: "button",
            registry: () => new ButtonRegistry(),
            handler: (template?: Record<string, unknown>) =>
                defineButton({
                    params: pick,
                    ...(template && { template: template as never }),
                    run: async () => {},
                }),
            template: () => ({
                type: ComponentType.Button,
                style: ButtonStyle.Primary,
                label: "Pick",
            }),
        },
        {
            name: "select menu",
            registry: () => new SelectMenuRegistry(),
            handler: (template?: Record<string, unknown>) =>
                template
                    ? defineSelectMenu({
                          params: pick,
                          template: template as never,
                          run: async () => {},
                      })
                    : defineSelectMenu({
                          componentType: ComponentType.UserSelect,
                          params: pick,
                          run: async () => {},
                      }),
            template: () => ({
                type: ComponentType.UserSelect,
                placeholder: "Pick",
            }),
        },
        {
            name: "modal",
            registry: () => new ModalRegistry(),
            handler: (template?: Record<string, unknown>) =>
                defineModal({
                    params: pick,
                    ...(template && { template: template as never }),
                    run: async () => {},
                }),
            template: () => form(),
        },
    ] as const;

    // The kinds table is a runtime union; every registry shares this build() shape.
    const registryOf = (kind: (typeof kinds)[number]) =>
        kind.registry() as unknown as ModalRegistry;

    for (const kind of kinds) {
        test(`${kind.name}: returns a fresh API copy with the encoded custom ID`, () => {
            const registry = registryOf(kind);
            const handler = kind.handler(kind.template() as never);
            registry.routes.set(pick.id, handler as never);

            const first = registry.build(pick, { owner: "a:b" });
            const second = registry.build(pick, { owner: "c" });

            assert.equal(first.custom_id, "pick:a%3Ab");
            assert.equal(second.custom_id, "pick:c");
            assert.equal("customId" in (handler.template ?? {}), false);
            assert.throws(
                () => registry.build("pick"),
                /belongs to a params handler/,
            );
        });

        test(`${kind.name}: a params template must omit customId`, () => {
            const template = { ...kind.template(), customId: "other" };

            assert.throws(
                () => kind.handler(template as never),
                /params templates must omit customId/,
            );
        });

        test(`${kind.name}: missing handlers, other keys, and missing templates throw`, () => {
            const registry = registryOf(kind);
            const stale = defineParams({
                id: "pick",
                keys: ["user"],
                schema: v.object({ user: v.string() }),
            });

            assert.throws(
                () => registry.build(pick, { owner: "a" }),
                new RegExp(`No ${kind.name} params handler is loaded`),
            );

            registry.routes.set(pick.id, kind.handler() as never);

            assert.throws(
                () => registry.build(stale, { user: "a" }),
                /declares different keys/,
            );
            assert.throws(
                () => registry.build(pick, { owner: "a" }),
                /has no template/,
            );
        });
    }
});
