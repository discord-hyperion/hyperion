import {
    defineCommand,
    guildOnly,
    requireBotPermissions,
    requirePermissions,
} from "@hyperion-js/core";
import {
    ApplicationCommandOptionType,
    InteractionContextType,
} from "discord.js";

export default defineCommand({
    // No defaultMemberPermissions here, so members without the
    // permission still see the command and the guard's reply can be tried.
    command: {
        name: "purge",
        description: "Delete recent messages in this channel.",
        contexts: [InteractionContextType.Guild],
        options: [
            {
                type: ApplicationCommandOptionType.Integer,
                name: "count",
                description: "How many messages to delete",
                required: true,
                minValue: 1,
                maxValue: 100,
            },
        ],
    },
    defer: true,
    guards: [
        guildOnly,
        requirePermissions("ManageMessages"),
        requireBotPermissions("ManageMessages", "ReadMessageHistory"),
    ],
    run: async ctx => {
        const channel = ctx.interaction.channel;

        if (!channel || !("bulkDelete" in channel)) {
            await ctx.reply("I can't delete messages in this channel.");

            return;
        }

        // Discord can't bulk-delete messages older than two weeks; skip them.
        const deleted = await channel.bulkDelete(ctx.options.count, true);

        await ctx.reply(
            `Deleted ${deleted.length} message${deleted.length === 1 ? "" : "s"}.`,
        );
    },
});
