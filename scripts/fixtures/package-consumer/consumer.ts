import {
    ChatInputCommandBuilder,
    TextDisplayBuilder,
} from "@discordjs/builders";
import {
    defineCommand,
    defineEvent,
    defineInput,
    defineSelectMenu,
    type ErrorResponseHandler,
    type SelectMenuContext,
} from "@hyperion-js/core";
import {
    type Collection,
    ComponentType,
    Events,
    type Message,
    MessageFlags,
    type User,
} from "discord.js";
import * as v from "valibot";

const input = defineInput({
    schema: v.object({ id: v.string() }),
    resolve: async ({ id }) => ({ todo: { id }, found: true }),
});
export const TypedCommand = defineCommand({
    builder: new ChatInputCommandBuilder()
        .setName("typed")
        .setDescription("Typed"),
    input,
    run: async ctx => {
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
    customId: "priority",
    componentType: ComponentType.StringSelect,
    defer: "update",
    ephemeral: false,
    input: priority,
    run: async ctx => {
        const [issues, value] = ctx.input;
        if (issues) return;
        value satisfies ("low" | "high")[];
        const message: Message = await ctx.reply("Updated");
        void message;
        await ctx.reply({
            components: [new TextDisplayBuilder().setContent("Layout")],
        });

        await ctx.reply({
            content: "No",
            // @ts-expect-error Pass ephemeral on the payload instead of flags.
            flags: MessageFlags.Ephemeral,
        });

        const badLayout = {
            content: "No",
            components: [new TextDisplayBuilder().setContent("Layout")],
        };
        // @ts-expect-error Layout components cannot be combined with content.
        await ctx.reply(badLayout);
    },
});

export const onError: ErrorResponseHandler = async (ctx, failure) => {
    if (failure.kind === "failed") {
        await ctx.reply(`Failed at ${failure.stage}`);
    }
};

const invalidResponseTypes = () => {
    defineCommand({
        builder: new ChatInputCommandBuilder()
            .setName("bad")
            .setDescription("Bad"),
        // @ts-expect-error Commands cannot defer with "update".
        defer: "update",
        run: () => {},
    });
    defineInput({
        schema: v.object({ id: v.string() }),
        // @ts-expect-error Deferral lives on the handler, not input.
        defer: true,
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
