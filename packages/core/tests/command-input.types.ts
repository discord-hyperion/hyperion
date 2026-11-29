import {
    ChatInputCommandBuilder,
    ChatInputCommandSubcommandBuilder,
    UserContextCommandBuilder,
} from "@discordjs/builders";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type {
    ApplicationCommandType,
    ChatInputCommandInteraction,
} from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type CommandContext,
    type CommandInputOptions,
    type CommandInputOutput,
    type CommandInputResult,
    type CommandOptions,
    type CommandRegistry,
    defineCommand,
    defineInput,
    defineSubcommand,
    type Subcommand,
    type SubcommandOptions,
} from "../src/index.ts";

type Todo = { id: string; name: string };
type RawSchema = StandardSchemaV1<
    { id: string; deadline: string; description?: string },
    { id: string; deadline: Date; description: string }
>;

export const inferredInputContracts = (
    schema: RawSchema,
    registry: CommandRegistry,
    ctx: CommandContext,
) => {
    const input = defineInput({
        schema,
        defer: true,
        resolve: async (values, resolverCtx) => {
            exactType<string>()(values.id);
            exactType<Date>()(values.deadline);
            exactType<string>()(values.description);
            exactType<CommandContext>()(resolverCtx);
            // @ts-expect-error Resolvers receive the original context.
            resolverCtx.input;
            // @ts-expect-error Schema output fields are checked.
            values.missing;
            const todo: Todo | null = values.id
                ? { id: values.id, name: values.description }
                : null;

            return {
                todo,
                message: values.description,
                overdue: values.deadline < new Date(),
            };
        },
    });
    const passthrough = defineInput({ schema });
    input satisfies CommandInputOptions<RawSchema>;
    passthrough satisfies CommandInputOptions<RawSchema>;

    const TodoCommand = defineCommand({
        builder: new ChatInputCommandBuilder()
            .setName("todo")
            .setDescription("Todo"),
        input,
        guards: [
            ctx => {
                exactType<ChatInputCommandInteraction>()(ctx.interaction);
                // @ts-expect-error Guards run before validation and resolution.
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

            exactType<Todo | null>()(value.todo);
            exactType<string>()(value.message);
            exactType<boolean>()(value.overdue);
            // @ts-expect-error Nullable todo results must be checked.
            value.todo.name;

            if (value.todo) {
                exactType<string>()(value.todo.name);
            }

            // @ts-expect-error Resolver output replaces raw schema fields.
            value.deadline;
            // @ts-expect-error Input results are readonly.
            ctx.input = [null, value];
        },
    });

    const TodoSubcommand = defineSubcommand({
        builder: new ChatInputCommandSubcommandBuilder()
            .setName("todo")
            .setDescription("Todo"),
        input,
        run: async ctx => {
            const [issues, value] = ctx.input;
            if (issues) return;
            exactType<Todo | null>()(value.todo);
            exactType<string>()(value.message);
        },
    });

    registry.set("todo", TodoCommand);
    registry.set("tools todo", TodoSubcommand);
    ({
        builder: new ChatInputCommandBuilder(),
        input,
    }) satisfies CommandOptions<typeof input>;
    ({
        builder: new ChatInputCommandSubcommandBuilder(),
        input,
    }) satisfies SubcommandOptions<typeof input>;
    // @ts-expect-error A typed definition requires the input object.
    ({ builder: new ChatInputCommandBuilder() }) satisfies CommandOptions<
        typeof input
    >;
    ({
        builder: new ChatInputCommandBuilder(),
        // @ts-expect-error Schema-free commands cannot configure input.
        input,
    }) satisfies CommandOptions;
    ({
        // @ts-expect-error Input definitions describe chat-input commands.
        builder: new UserContextCommandBuilder(),
        input,
    }) satisfies CommandOptions<typeof input>;
    ({
        builder: new UserContextCommandBuilder(),
        // @ts-expect-error Context-menu commands do not accept input definitions.
        input,
    }) satisfies CommandOptions<ApplicationCommandType.User>;
    // @ts-expect-error The generic is the input definition, not a schema.
    type _SchemaGeneric = Subcommand<RawSchema>;
    // @ts-expect-error The context generic is the input definition, not a schema.
    type _SchemaContext = CommandContext<RawSchema>;
    // @ts-expect-error Schema-free contexts do not expose input.
    ctx.input;

    return { input, passthrough };
};

type Definitions = ReturnType<typeof inferredInputContracts>;

export const inputOutputContracts = (
    resolved: CommandInputResult<Definitions["input"]>,
    plain: CommandContext<Definitions["passthrough"]>,
    promisedSchema: StandardSchemaV1<unknown, Promise<Todo>>,
) => {
    const [issues, value] = resolved;

    if (!issues) {
        exactType<CommandInputOutput<Definitions["input"]>>()(value);
        exactType<Todo | null>()(value.todo);
        exactType<string>()(value.message);
    }

    const [schemaIssues, schemaValue] = plain.input;

    if (!schemaIssues) {
        exactType<string>()(schemaValue.id);
        exactType<Date>()(schemaValue.deadline);
        exactType<string>()(schemaValue.description);
        // @ts-expect-error Schema-only output fields are checked, not `any`.
        schemaValue.missing;
    }

    const promisedInput = defineInput({ schema: promisedSchema });
    const promisedOutput = (
        value: CommandInputOutput<typeof promisedInput>,
    ) => {
        exactType<Promise<Todo>>()(value);
        // @ts-expect-error Schema output is preserved, not widened to `any`.
        exactType<string>()(value);
    };

    return promisedOutput;
};

export const invalidInputContracts = (schema: RawSchema) => {
    // @ts-expect-error An input configuration requires a schema.
    defineInput({ defer: true });
    // @ts-expect-error A resolver's argument comes from the schema output.
    defineInput({ schema, resolve: (id: string) => id });
    // @ts-expect-error Resolver configuration must be callable.
    defineInput({ schema, resolve: 42 });
    // @ts-expect-error Per-option resolvers have been replaced.
    defineInput({ schema, resolvers: {} });
    // @ts-expect-error Deferral remains a boolean.
    defineInput({ schema, defer: "private" });
};
