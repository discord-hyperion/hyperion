import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    command: {
        name: "version",
        description: "Show the Node.js version running the bot",
    },
    run: async ctx => {
        await ctx.reply({
            content: `Node.js version: ${process.version}.`,
        });
    },
});
