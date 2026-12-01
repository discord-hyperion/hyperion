import type { StandardSchemaV1 } from "@standard-schema/spec";
import {
    ComponentType,
    type ModalSubmitInteraction,
    TextInputStyle,
} from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    defineCommand,
    defineInput,
    defineModal,
    type ModalContext,
    type ModalHandlerOptions,
    type ModalInputOptions,
    type ModalRegistry,
} from "../src/index.ts";

const sampleTemplate = {
    customId: "todo.create",
    title: "Create todo",
    components: [
        {
            type: ComponentType.Label,
            label: "Name",
            component: {
                type: ComponentType.TextInput,
                customId: "name",
                style: TextInputStyle.Short,
            },
        },
    ],
} as const;

export const modalInputContracts = (
    schema: StandardSchemaV1<
        { name: string },
        { name: string; deadline: Date }
    >,
    registry: ModalRegistry,
    plain: ModalContext,
) => {
    const input = defineInput({
        schema,
        resolve: async (values, ctx: ModalContext) => {
            exactType<string>()(values.name);
            exactType<Date>()(values.deadline);
            exactType<ModalSubmitInteraction>()(ctx.interaction);
            // @ts-expect-error Resolvers receive the original context.
            ctx.input;
            // @ts-expect-error Resolver values come from schema output.
            values.missing;

            return {
                todo: { name: values.name, owner: ctx.interaction.user.id },
            };
        },
    });
    input satisfies ModalInputOptions<typeof schema>;

    const CreateTodo = defineModal({
        template: sampleTemplate,
        input,
        guards: [
            ctx => {
                exactType<ModalSubmitInteraction>()(ctx.interaction);
                // @ts-expect-error Guards run before input processing.
                ctx.input;
                throw new Error("Type-only fixture");
            },
        ],
        run: async ctx => {
            const [issues, value] = ctx.input;

            if (issues) {
                exactType<undefined>()(value);
                exactType<readonly StandardSchemaV1.Issue[]>()(issues);

                return;
            }

            exactType<string>()(value.todo.name);
            exactType<string>()(value.todo.owner);
            // @ts-expect-error Resolved output replaces schema output.
            value.deadline;
            // @ts-expect-error Result remains typed, not any.
            value.missing;
            // @ts-expect-error Input is readonly.
            ctx.input = [null, value];
        },
    });

    registry.set("todo.create", CreateTodo);
    const withoutResolver = defineInput({ schema });
    const passthrough = (
        ctx: ModalContext<{ input: typeof withoutResolver }>,
    ) => {
        const [issues, value] = ctx.input;
        if (issues) return;
        exactType<Date>()(value.deadline);
        exactType<string>()(value.name);
    };
    const missingInput = { template: sampleTemplate };
    // @ts-expect-error Typed modals require input configuration.
    missingInput satisfies ModalHandlerOptions<{ input: typeof input }>;
    const configured = { template: sampleTemplate, input };
    // @ts-expect-error Schema-free modal definitions cannot configure input.
    configured satisfies ModalHandlerOptions;
    // @ts-expect-error Schema-free contexts have no input.
    plain.input;
    // @ts-expect-error Command resolvers cannot serve modal submissions.
    type _WrongContext = ModalContext<{
        input: ReturnType<typeof commandInput>;
    }>;
    const wrongCommand = defineCommand({
        command: { name: "bad", description: "Bad" },
        // @ts-expect-error Modal resolvers cannot serve chat-input commands.
        input,
        run: () => {},
    });

    return { CreateTodo, passthrough, wrongCommand };
};

const commandInput = () =>
    defineInput({
        schema: {
            "~standard": {
                version: 1,
                vendor: "test",
                validate: value => ({ value }),
            },
        },
        resolve: (_value, ctx) => ctx.interaction.commandName,
    });

export const contextFreeModalResolver = (
    schema: StandardSchemaV1<unknown, { name: string }>,
) => {
    const input = defineInput({
        schema,
        resolve: async ({ name }) => ({ todo: { name } }),
    });
    const ContextFree = defineModal({
        template: sampleTemplate,
        input,
        run: async ctx => {
            const [issues, value] = ctx.input;
            if (issues) return;
            exactType<string>()(value.todo.name);
        },
    });

    return ContextFree;
};
