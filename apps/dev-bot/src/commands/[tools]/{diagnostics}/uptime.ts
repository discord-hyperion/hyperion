import { ChatInputCommandSubcommandBuilder } from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("uptime")
        .setDescription("Show how long this process has been running"),
    run: async ctx => {
        await ctx.reply({
            content: `Process uptime: ${Math.floor(process.uptime())} seconds.`,
        });
    },
});
