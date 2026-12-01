import { ChatInputCommandSubcommandBuilder } from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("latency")
        .setDescription("Show the bot's gateway heartbeat latency"),
    run: async ctx => {
        await ctx.reply({
            content:
                ctx.client.ping === null
                    ? "Gateway latency is not available yet."
                    : `Gateway latency: ${Math.round(ctx.client.ping)} ms.`,
        });
    },
});
