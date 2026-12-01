import { MessageContextCommandBuilder } from "@discordjs/builders";
import { defineCommand } from "@hyperion-js/core";

export default defineCommand({
    builder: new MessageContextCommandBuilder().setName("Inspect"),
    run: async ctx => {
        const message = ctx.interaction.targetMessage;

        await ctx.reply({
            content: `Message: ${message.id}. Author: ${message.author.username}.`,
            allowedMentions: { parse: [] },
        });
    },
});
