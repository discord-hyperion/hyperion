import { ChatInputCommandSubcommandBuilder } from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("version")
        .setDescription("Show the Node.js version running the bot"),
    run: async ctx => {
        await ctx.reply({
            content: `Node.js version: ${process.version}.`,
        });
    },
});
