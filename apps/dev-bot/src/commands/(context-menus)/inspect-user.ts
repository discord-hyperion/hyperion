import { UserContextCommandBuilder } from "@discordjs/builders";
import { defineCommand, ownerOnly } from "@hyperion-js/core";

export default defineCommand({
    builder: new UserContextCommandBuilder().setName("Inspect"),
    guards: [ownerOnly],
    run: async ctx => {
        const user = ctx.interaction.targetUser;

        await ctx.reply({
            content: `User: ${user.username} (${user.id}).`,
            allowedMentions: { parse: [] },
        });
    },
});
