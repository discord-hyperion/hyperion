import { defineCommand, ownerOnly } from "@hyperion-js/core";

export default defineCommand({
    command: {
        name: "ping",
        description: "Check whether the bot is responding.",
    },
    ephemeral: false,
    guards: [ownerOnly],
    run: async ctx => {
        await ctx.reply("Pong!");
    },
});
