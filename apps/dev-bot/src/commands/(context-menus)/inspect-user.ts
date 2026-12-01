import { defineCommand, ownerOnly } from "@hyperion-js/core";
import { ApplicationCommandType } from "discord.js";

export default defineCommand({
    command: {
        type: ApplicationCommandType.User,
        name: "Inspect",
    },
    guards: [ownerOnly],
    run: async ctx => {
        const user = ctx.interaction.targetUser;

        await ctx.reply({
            content: `User: ${user.username} (${user.id}).`,
            allowedMentions: { parse: [] },
        });
    },
});
