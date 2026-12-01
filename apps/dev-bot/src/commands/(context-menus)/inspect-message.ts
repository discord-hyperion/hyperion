import { defineCommand } from "@hyperion-js/core";
import { ApplicationCommandType } from "discord.js";

export default defineCommand({
    command: {
        type: ApplicationCommandType.Message,
        name: "Inspect",
    },
    run: async ctx => {
        const message = ctx.interaction.targetMessage;

        await ctx.reply({
            content: `Message: ${message.id}. Author: ${message.author.username}.`,
            allowedMentions: { parse: [] },
        });
    },
});
