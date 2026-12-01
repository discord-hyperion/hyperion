import {
    ApplicationCommandOptionType,
    ApplicationCommandType,
    Collection,
} from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type AutocompleteContext,
    type Command,
    type CommandContext,
    type CommandRegistry,
    defineParentCommand,
    defineSubcommand,
    type GuardProvider,
    ownerOnly,
    type ParentCommand,
    type ParentCommandData,
    type Subcommand,
    type SubcommandData,
} from "../src/index.ts";

export const subcommandContracts = (
    registry: CommandRegistry,
    parent: ParentCommand,
    leaf: Subcommand,
    ctx: CommandContext,
    autocompleteCtx: AutocompleteContext,
) => {
    registry.parents satisfies Collection<string, ParentCommand>;
    registry.resolve("ping") satisfies Command | undefined;
    registry.resolveSubcommand("tools", "ping") satisfies
        | Subcommand
        | undefined;
    parent.command satisfies ParentCommandData;
    leaf.command satisfies SubcommandData;
    parent.guards satisfies readonly GuardProvider<CommandContext>[];
    leaf.guards satisfies readonly GuardProvider<CommandContext>[];
    leaf.run(ctx) satisfies void | Promise<void>;
    leaf.autocomplete?.(autocompleteCtx) satisfies
        | void
        | Promise<void>
        | undefined;
    parent.serialize("tools", Object.freeze([leaf]));

    // @ts-expect-error Parent metadata has no executable handler.
    parent.run(ctx);
    // @ts-expect-error A leaf is separate from a standalone Command.
    leaf satisfies Command;
    // @ts-expect-error A standalone Command cannot be a discovered leaf.
    parent.serialize("tools", [registry.resolve("ping") as Command]);
    // @ts-expect-error Parent declarations are readonly.
    parent.command = { description: "Replaced" };
    // @ts-expect-error Leaf declarations are readonly.
    leaf.command = { name: "x", description: "Replaced" };
    // @ts-expect-error Parent guard lists cannot be mutated.
    parent.guards.push(ownerOnly);
    // @ts-expect-error Leaf guard lists cannot be mutated.
    leaf.guards.push(ownerOnly);
    // @ts-expect-error The parent collection property cannot be replaced.
    registry.parents = new Collection<string, ParentCommand>();
    // @ts-expect-error Run requires a command context rather than autocomplete.
    leaf.run(autocompleteCtx);
    // @ts-expect-error Autocomplete requires its own context.
    leaf.autocomplete?.(ctx);

    const Tools = defineParentCommand({
        command: { description: "Tools" },
        guards: [
            ctx => {
                exactType<CommandContext>()(ctx);
                ctx.interaction.options.getString("query") satisfies
                    | string
                    | null;
                // @ts-expect-error Parent guards do not receive a context-menu target.
                ctx.interaction.targetUser;

                return ownerOnly;
            },
        ],
    });

    const Search = defineSubcommand({
        command: { name: "search", description: "Search" },
        guards: [
            async ctx => {
                exactType<CommandContext>()(ctx);
                ctx.interaction.options.getString("query") satisfies
                    | string
                    | null;
                // @ts-expect-error Leaf guards do not receive autocomplete contexts.
                ctx.interaction.respond([]);

                return ownerOnly;
            },
        ],
        run: async ctx => {
            await ctx.interaction.reply("Result");
        },
        autocomplete: async ctx => {
            ctx.interaction.options.getFocused();
            await ctx.interaction.respond([]);
        },
    });

    const ParentWithOptions = defineParentCommand({
        command: {
            description: "Tools",
            // @ts-expect-error Parents cannot define options inline.
            options: [],
        },
    });

    const ContextMenuParent = defineParentCommand({
        command: {
            description: "Inspect",
            // @ts-expect-error Context-menu types cannot define parents.
            type: ApplicationCommandType.User,
        },
    });

    const SubcommandWithType = defineSubcommand({
        command: {
            name: "search",
            description: "Search",
            // @ts-expect-error Subcommands omit type.
            type: ApplicationCommandOptionType.Subcommand,
        },
        run: async _ctx => {},
    });

    const WrongContext = defineSubcommand({
        command: { name: "wrong", description: "Wrong" },
        // @ts-expect-error Leaves cannot handle user context-menu command contexts.
        run: async (_ctx: CommandContext<ApplicationCommandType.User>) => {},
    });

    return {
        Tools,
        Search,
        ParentWithOptions,
        ContextMenuParent,
        SubcommandWithType,
        WrongContext,
    };
};
