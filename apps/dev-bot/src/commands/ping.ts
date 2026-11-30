import { ChatInputCommandBuilder } from "@discordjs/builders";
import { defineCommand, ownerOnly } from "@hyperion-js/core";

export default defineCommand({
    builder: new ChatInputCommandBuilder()
        .setName("ping")
        .setDescription("Check whether the bot is responding."),
    ephemeral: false,
    guards: [ownerOnly],
    run: async ctx => {
        await ctx.reply("Pong!");
    },
});
