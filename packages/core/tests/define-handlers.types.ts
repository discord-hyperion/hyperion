import {
    ApplicationCommandType,
    ButtonStyle,
    type ChatInputCommandInteraction,
    ComponentType,
    Events,
    type Message,
    TextInputStyle,
    type User,
    type UserSelectMenuInteraction,
} from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type ButtonContext,
    type ButtonHandler,
    defineButton,
    defineCommand,
    defineEvent,
    defineGuard,
    defineInput,
    defineModal,
    defineParams,
    defineSelectMenu,
    defineSubcommand,
    type InteractionContext,
    paramOwner,
} from "../src/index.ts";

const ticket = defineParams({
    id: "ticket.close",
    keys: ["ticketId", "owner"],
    schema: v.object({ ticketId: v.string(), owner: v.string() }),
});

export const buttons = [
    // Params type ctx.params, with no type argument, and params template omits customId.
    defineButton({
        params: ticket,
        template: {
            type: ComponentType.Button,
            style: ButtonStyle.Primary,
            label: "Close",
        },
        guards: [paramOwner("owner")],
        run: ctx => {
            const [issues, params] = ctx.params;

            if (issues) return;

            exactType<string>()(params.ticketId);
        },
    }),
    // Without params, there's no ctx.params.
    defineButton({
        customId: "profile.refresh",
        run: async ctx => {
            // @ts-expect-error A handler without params has no ctx.params.
            void ctx.params;
            await ctx.interaction.deferUpdate();
        },
    }),
    // @ts-expect-error A handler takes a custom ID or a template, not both.
    defineButton({
        customId: "both",
        template: {
            type: ComponentType.Button as const,
            customId: "both",
            style: ButtonStyle.Primary as const,
            label: "Both",
        },
        run: () => {},
    }),
    // @ts-expect-error Every handler needs run.
    defineButton({ customId: "missing" }),
];

// A helper typed with the context type accepts the inferred context.
const closeTicket = (ctx: ButtonContext<{ params: typeof ticket }>) =>
    ctx.params;

export const helper = defineButton({
    params: ticket,
    run: ctx => {
        closeTicket(ctx);
    },
});

// A handler refers to itself through its constant.
const refresh = defineButton({
    customId: "self.refresh",
    run: ctx => {
        ctx.client.buttons.build(refresh.customId);
    },
});

export { refresh };

const assign = defineParams({
    id: "ticket.assign",
    keys: ["ticketId"],
    schema: v.object({ ticketId: v.string() }),
});

const guildOnly = defineGuard<InteractionContext>({
    name: "guild-only",
    description: "Use this in a server.",
    run: ctx => ctx.interaction.inGuild(),
});

export const selectMenus = [
    // The kind (inferred from template), params, and an inline resolver that reads ctx.params.
    defineSelectMenu({
        params: assign,
        template: {
            type: ComponentType.UserSelect,
        },
        defer: "update",
        guards: [guildOnly],
        input: {
            schema: v.array(v.string()),
            resolve: (ids, ctx) => {
                exactType<string[]>()(ids);
                const [, params] = ctx.params;

                return { first: ids[0], ticketId: params?.ticketId };
            },
        },
        run: ctx => {
            exactType<UserSelectMenuInteraction>()(ctx.interaction);
            const [issues, value] = ctx.input;

            if (issues) return;

            exactType<string | undefined>()(value.first);
            exactType<string | undefined>()(value.ticketId);
        },
    }),
    // Shared input from defineInput(), without a resolver.
    defineSelectMenu({
        template: {
            type: ComponentType.StringSelect,
            customId: "colour",
            options: [{ label: "Blue", value: "blue" }],
        },
        input: defineInput({ schema: v.array(v.string()) }),
        run: ctx => {
            const [issues, colours] = ctx.input;

            if (issues) return;

            exactType<string[]>()(colours);
        },
    }),
    // Without input or template, declare componentType; there's no ctx.input.
    defineSelectMenu({
        componentType: ComponentType.StringSelect,
        customId: "plain",
        run: ctx => {
            exactType<string[]>()(ctx.interaction.values);
            // @ts-expect-error A handler without input has no ctx.input.
            void ctx.input;
        },
    }),
];

export const modals = [
    defineModal({
        params: assign,
        template: {
            title: "Assign",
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
        },
        input: {
            schema: v.object({ title: v.string() }),
            resolve: async ({ title }) => title.trim(),
        },
        run: ctx => {
            const [issues, title] = ctx.input;

            if (issues) return;

            exactType<string>()(title);
            ctx.params satisfies unknown;
        },
    }),
];

export const commands = [
    // A chat-input command with inline input.
    defineCommand({
        command: { name: "echo", description: "Echo" },
        defer: true,
        input: {
            schema: v.object({ text: v.string() }),
        },
        run: ctx => {
            exactType<ChatInputCommandInteraction>()(ctx.interaction);
            const [issues, value] = ctx.input;

            if (issues) return;

            exactType<string>()(value.text);
        },
        autocomplete: async ctx => {
            await ctx.interaction.respond([]);
        },
    }),
    // The declaration's type decides a context menu's kind.
    defineCommand({
        command: { name: "Inspect", type: ApplicationCommandType.User },
        run: ctx => {
            exactType<User>()(ctx.interaction.targetUser);
        },
    }),
    defineCommand({
        command: { name: "Quote", type: ApplicationCommandType.Message },
        run: ctx => {
            exactType<Message>()(ctx.interaction.targetMessage);
        },
    }),
    defineCommand({
        command: { name: "Inspect", type: ApplicationCommandType.User },
        // @ts-expect-error Context menus have no autocomplete.
        autocomplete: async () => {},
        run: () => {},
    }),
];

export const subcommands = [
    defineSubcommand({
        command: { name: "close", description: "Close" },
        input: {
            schema: v.object({ id: v.string() }),
            resolve: ({ id }) => ({ ticket: id }),
        },
        run: ctx => {
            const [issues, value] = ctx.input;

            if (issues) return;

            exactType<string>()(value.ticket);
        },
    }),
];

export const events = [
    defineEvent({
        event: Events.ClientReady,
        once: true,
        run: ctx => {
            const [client] = ctx.args;

            exactType<string>()(client.user.id);
        },
    }),
    defineEvent({
        event: Events.MessageCreate,
        run: ctx => {
            const [message] = ctx.args;

            message satisfies Message;
        },
    }),
    // @ts-expect-error Event names follow discord.js's event map.
    defineEvent({ event: "client-ready", run: () => {} }),
];

// @ts-expect-error Handlers are defined with a function, not subclassed.
export class Subclassed extends ButtonHandler {}

// The class name stays as the type of what a define function returns.
export const typed: ButtonHandler = defineButton({
    customId: "typed",
    run: () => {},
});
