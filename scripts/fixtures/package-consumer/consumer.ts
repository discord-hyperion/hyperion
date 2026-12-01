import {
    defineButton,
    defineCommand,
    defineEvent,
    defineInput,
    defineModal,
    defineParams,
    defineSelectMenu,
    type ErrorResponseHandler,
    type SelectMenuContext,
} from "@hyperion-js/core";
import {
    ApplicationCommandOptionType,
    ButtonStyle,
    type Collection,
    ComponentType,
    Events,
    type Message,
    MessageFlags,
    TextInputStyle,
    type User,
} from "discord.js";
import * as v from "valibot";

const input = defineInput({
    schema: v.object({ id: v.string() }),
    resolve: async ({ id }) => ({ todo: { id }, found: true }),
});
export const TypedCommand = defineCommand({
    command: {
        name: "typed",
        description: "Typed",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "id",
                description: "Todo ID",
                required: true,
                autocomplete: true,
            },
        ],
    },
    input,
    autocomplete: async ctx => {
        ctx.focused.name satisfies "id";
        ctx.options.id satisfies string | undefined;
    },
    run: async ctx => {
        ctx.options.id satisfies string;
        const [issues, value] = ctx.input;
        if (issues) return;
        value.todo.id satisfies string;
        value.found satisfies boolean;
        // @ts-expect-error Inferred output must not degrade to any.
        value.missing;
        // @ts-expect-error Inferred id remains a string.
        const _wrong: number = value.todo.id;
    },
});

const ReadyHandler = defineEvent({
    event: Events.ClientReady,
    run: async ctx => {
        ctx.args[0].user.id satisfies string;
        // @ts-expect-error Readiness provides one argument, not an arbitrary tuple.
        ctx.args[1];
        // @ts-expect-error Managed event registries do not permit raw mutation.
        ctx.client.events.clear();
    },
});
void ReadyHandler;

const priority = defineInput({
    schema: v.array(v.picklist(["low", "high"])),
});
export const PriorityMenu = defineSelectMenu({
    template: {
        type: ComponentType.StringSelect,
        customId: "priority",
        options: [
            { label: "Low", value: "low" },
            { label: "High", value: "high" },
        ],
    },
    defer: "update",
    ephemeral: false,
    input: priority,
    run: async ctx => {
        ctx.values satisfies readonly ("low" | "high")[];
        const [issues, value] = ctx.input;
        if (issues) return;
        value satisfies ("low" | "high")[];
        const message: Message = await ctx.reply("Updated");
        void message;

        await ctx.reply({
            components: [
                { type: ComponentType.TextDisplay, content: "Layout" },
            ],
        });

        await ctx.reply({
            content: "No",
            // @ts-expect-error Pass ephemeral on the payload instead of flags.
            flags: MessageFlags.Ephemeral,
        });

        const badLayout = {
            content: "No",
            components: [
                { type: ComponentType.TextDisplay, content: "Layout" },
            ],
        } as const;
        // @ts-expect-error Layout components cannot be combined with content.
        await ctx.reply(badLayout);
    },
});

export const TypedModal = defineModal({
    template: {
        customId: "feedback",
        title: "Feedback",
        components: [
            {
                type: ComponentType.Label,
                label: "Message",
                component: {
                    type: ComponentType.TextInput,
                    customId: "message",
                    style: TextInputStyle.Paragraph,
                },
            },
        ],
    },
    run: ctx => {
        ctx.values.message satisfies string;
    },
});

const itemParams = defineParams({
    id: "item.act",
    keys: ["id"],
    schema: v.object({ id: v.string() }),
});
export const ParamsTemplateButton = defineButton({
    params: itemParams,
    template: {
        type: ComponentType.Button,
        style: ButtonStyle.Primary,
        label: "Act",
    },
    run: () => {},
});

export const onError: ErrorResponseHandler = async (ctx, failure) => {
    if (failure.kind === "failed") {
        await ctx.reply(`Failed at ${failure.stage}`);
    }
};

const invalidResponseTypes = () => {
    defineCommand({
        command: { name: "bad", description: "Bad" },
        // @ts-expect-error Commands cannot defer with "update".
        defer: "update",
        run: () => {},
    });
    defineInput({
        schema: v.object({ id: v.string() }),
        // @ts-expect-error Deferral lives on the handler, not input.
        defer: true,
    });
    defineButton({
        params: itemParams,
        template: {
            type: ComponentType.Button,
            style: ButtonStyle.Primary,
            // @ts-expect-error Params templates must omit customId.
            customId: "item.act",
            label: "Bad",
        },
        run: () => {},
    });
};
void invalidResponseTypes;

export const InlineInput = defineSelectMenu({
    customId: "inline",
    componentType: ComponentType.UserSelect,
    input: {
        schema: v.array(v.string()),
        resolve: ids => ({ first: ids[0] }),
    },
    run: ctx => {
        ctx.interaction.users satisfies Collection<string, User>;
        const [issues, value] = ctx.input;
        if (issues) return;
        value.first satisfies string | undefined;
    },
});

// @ts-expect-error A misspelled type-argument key is rejected, not ignored.
export type Misspelled = SelectMenuContext<{ inptu: typeof priority }>;
