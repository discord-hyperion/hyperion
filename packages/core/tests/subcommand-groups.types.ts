import {
    ApplicationCommandOptionType,
    type ApplicationCommandSubGroupData,
    ApplicationCommandType,
    Collection,
} from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type CommandContext,
    type CommandRegistry,
    defineSubcommandGroup,
    type GuardProvider,
    ownerOnly,
    type Subcommand,
    type SubcommandGroup,
    type SubcommandGroupData,
} from "../src/index.ts";

export const subcommandGroupContracts = (
    registry: CommandRegistry,
    group: SubcommandGroup,
    ctx: CommandContext,
    leaf: Subcommand,
) => {
    registry.groups satisfies Collection<string, SubcommandGroup>;
    registry.resolveGroup("ticket", "settings") satisfies
        | SubcommandGroup
        | undefined;
    registry.resolveSubcommand("ticket", "view", "settings") satisfies
        | Subcommand
        | undefined;
    registry.resolve(
        "ticket",
        ApplicationCommandType.ChatInput,
        "view",
        "settings",
    ) satisfies Subcommand | undefined;
    group.command satisfies SubcommandGroupData;
    group.compose(
        "settings",
        Object.freeze([leaf]),
    ) satisfies ApplicationCommandSubGroupData;
    group.guards satisfies readonly GuardProvider<CommandContext>[];

    // @ts-expect-error Groups are non-executable metadata.
    group.run(ctx);
    // @ts-expect-error Groups cannot implement autocomplete hooks.
    group.autocomplete(ctx);
    // @ts-expect-error Groups are not executable leaves.
    group satisfies Subcommand;
    // @ts-expect-error Group declarations cannot be replaced.
    group.command = { description: "Replaced" };
    // @ts-expect-error Group guards are readonly.
    group.guards.push(ownerOnly);
    // @ts-expect-error Group collections cannot be replaced.
    registry.groups = new Collection<string, SubcommandGroup>();
    // @ts-expect-error Context-menu commands cannot have grouped leaves.
    registry.resolve("ticket", ApplicationCommandType.User, "view", "settings");

    const Settings = defineSubcommandGroup({
        command: { description: "Settings" },
        guards: [
            ctx => {
                exactType<CommandContext>()(ctx);
                ctx.interaction.options.getString("query") satisfies
                    | string
                    | null;
                // @ts-expect-error Group guards receive command contexts, not autocomplete contexts.
                ctx.interaction.respond([]);

                return ownerOnly;
            },
        ],
    });
    const WithInlineOptions = defineSubcommandGroup({
        command: {
            description: "Settings",
            // @ts-expect-error Groups cannot declare children inline.
            options: [],
        },
    });
    const WithType = defineSubcommandGroup({
        command: {
            description: "Settings",
            // @ts-expect-error Group declarations omit type.
            type: ApplicationCommandOptionType.SubcommandGroup,
        },
    });

    return { Settings, WithInlineOptions, WithType };
};
