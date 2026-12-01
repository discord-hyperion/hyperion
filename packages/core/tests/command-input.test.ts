import assert from "node:assert/strict";
import { test } from "node:test";
import {
    ApplicationCommandOptionType,
    ApplicationCommandType,
} from "discord.js";
import {
    type CommandInputOptions,
    type CommandInputSchema,
    defineCommand,
    defineSubcommand,
} from "../src/index.ts";

const schema: CommandInputSchema = {
    "~standard": {
        version: 1,
        vendor: "test",
        validate: () => {
            throw new Error("Must not validate during construction");
        },
    },
};

type Input = CommandInputOptions<typeof schema>;

const handlers = [
    [
        "defineCommand",
        (input: Input) =>
            defineCommand({
                command: {
                    name: "todo",
                    description: "Todo",
                    options: [
                        {
                            type: ApplicationCommandOptionType.String,
                            name: "todo",
                            description: "ID",
                        },
                    ],
                },
                input,
                run: () => {},
            }),
    ],
    [
        "defineSubcommand",
        (input: Input) =>
            defineSubcommand({
                command: {
                    name: "todo",
                    description: "Todo",
                    options: [
                        {
                            type: ApplicationCommandOptionType.String,
                            name: "todo",
                            description: "ID",
                        },
                    ],
                },
                input,
                run: () => {},
            }),
    ],
] as const;

for (const [name, define] of handlers) {
    test(`${name} retains shared schema and snapshots a lazy resolver`, () => {
        const resolver = (_value: unknown) => {
            throw new Error("Must not resolve during construction");
        };
        const input = {
            schema,
            resolve: resolver,
        };
        const handler = define(input);
        assert.notEqual(handler.input, input);
        assert.equal(Object.isFrozen(handler.input), true);
        assert.equal(handler.input?.schema, schema);
        assert.equal(handler.input?.resolve, resolver);
        input.resolve = () => {
            throw new Error("Replacement must not be used");
        };
        assert.equal(handler.input?.resolve, resolver);
    });

    test(`${name} rejects invalid and legacy resolver configuration`, () => {
        assert.throws(
            () =>
                define({
                    schema,
                    // @ts-expect-error Exercise runtime rejection for JavaScript callers.
                    resolve: 42,
                }),
            /must be a function/,
        );
        assert.throws(
            () =>
                define({
                    schema,
                    // @ts-expect-error The per-option resolver API has been removed.
                    resolvers: { todo: () => null },
                }),
            /Use input.resolve/,
        );
        assert.throws(
            () =>
                define({
                    schema,
                    // @ts-expect-error Deferral moved from input to the handler.
                    defer: true,
                }),
            /Configure defer on the handler/,
        );
    });

    test(`${name} rejects incomplete input configuration`, () => {
        assert.throws(
            // @ts-expect-error Exercise runtime rejection for JavaScript callers.
            () => define({}),
            /Standard Schema v1/,
        );
        assert.throws(
            // @ts-expect-error Exercise runtime rejection for JavaScript callers.
            () => define({ resolve: () => null }),
            /Standard Schema v1/,
        );
        assert.throws(
            () =>
                define({
                    schema: {
                        "~standard": {
                            // @ts-expect-error Exercise runtime rejection for JavaScript callers.
                            version: 2,
                            validate: () => ({ value: null }),
                        },
                    },
                }),
            /Standard Schema v1/,
        );
    });
}

test("context-menu commands reject input configuration at runtime", () => {
    assert.throws(
        () =>
            defineCommand({
                command: {
                    type: ApplicationCommandType.User,
                    name: "Inspect",
                },
                // @ts-expect-error Exercise runtime rejection for JavaScript callers.
                input: { schema },
                run: () => {},
            }),
        /require a chat-input command/,
    );
});
