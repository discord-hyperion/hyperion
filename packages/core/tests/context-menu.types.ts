import { ApplicationCommandType } from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type AnyInteraction,
    type Command,
    type CommandContext,
    type CommandOptions,
    type CommandRegistry,
    defineCommand,
    ownerOnly,
    type Subcommand,
} from "../src/index.ts";

export const contextMenuContracts = (
    userCtx: CommandContext<ApplicationCommandType.User>,
    messageCtx: CommandContext<ApplicationCommandType.Message>,
    slashCtx: CommandContext,
    registry: CommandRegistry,
) => {
    userCtx.interaction satisfies AnyInteraction;
    messageCtx.interaction satisfies AnyInteraction;
    exactType<string>()(userCtx.interaction.targetUser.username);
    userCtx.interaction.targetMember;
    exactType<string>()(messageCtx.interaction.targetMessage.content);
    exactType<string | null>()(slashCtx.interaction.options.getString("query"));
    registry.resolve("Inspect", ApplicationCommandType.User) satisfies
        | Command<ApplicationCommandType.User>
        | undefined;
    registry.resolve("Inspect", ApplicationCommandType.Message) satisfies
        | Command<ApplicationCommandType.Message>
        | undefined;
    registry.resolve("inspect") satisfies Command | undefined;
    registry.resolveSubcommand("tools", "ping") satisfies
        | Subcommand
        | undefined;
    registry.resolve(
        "tools",
        ApplicationCommandType.ChatInput,
        "ping",
    ) satisfies Subcommand | undefined;
    // @ts-expect-error Context-menu commands cannot resolve subcommands.
    registry.resolve("Inspect", ApplicationCommandType.User, "ping");

    // @ts-expect-error User contexts do not expose a selected message.
    userCtx.interaction.targetMessage;
    // @ts-expect-error Message contexts do not expose a selected user.
    messageCtx.interaction.targetUser;
    // @ts-expect-error Context menus have no slash-command string options.
    userCtx.interaction.options.getString("query");
    // @ts-expect-error A non-default generic lookup must specify its type argument at runtime.
    registry.resolve<ApplicationCommandType.User>("Inspect");

    const userOptions: CommandOptions<ApplicationCommandType.User> = {
        command: { name: "Inspect", type: ApplicationCommandType.User },
        guards: [
            ctx => {
                exactType<string>()(ctx.interaction.targetUser.id);

                return ownerOnly;
            },
        ],
    };
    const messageOptions: CommandOptions<ApplicationCommandType.Message> = {
        command: { name: "Inspect", type: ApplicationCommandType.Message },
        guards: [
            ctx => {
                exactType<string>()(ctx.interaction.targetMessage.id);

                return ownerOnly;
            },
        ],
    };
    const wrongCommand: CommandOptions<ApplicationCommandType.User> = {
        // @ts-expect-error Context menus cannot use a chat-input command declaration.
        command: { name: "inspect", description: "Inspect" },
    };
    const userAsMessage: CommandOptions<ApplicationCommandType.Message> = {
        // @ts-expect-error Message commands require ApplicationCommandType.Message.
        command: { name: "Inspect", type: ApplicationCommandType.User },
    };
    const messageAsUser: CommandOptions<ApplicationCommandType.User> = {
        // @ts-expect-error User commands require ApplicationCommandType.User.
        command: { name: "Inspect", type: ApplicationCommandType.Message },
    };

    const IncorrectMessage = defineCommand({
        command: { name: "Inspect", type: ApplicationCommandType.User },
        run: async ctx => {
            // @ts-expect-error A user declaration makes a user command, which has no target message.
            await ctx.interaction.reply(ctx.interaction.targetMessage.id);
        },
    });
    const wrongGuards: CommandOptions<ApplicationCommandType.Message> = {
        command: { name: "Inspect", type: ApplicationCommandType.Message },
        // @ts-expect-error User-specific guards cannot be attached to message commands.
        guards: userOptions.guards,
    };

    return {
        userOptions,
        messageOptions,
        wrongCommand,
        userAsMessage,
        messageAsUser,
        IncorrectMessage,
        wrongGuards,
    };
};
