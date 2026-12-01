import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    data: {
        name: "uptime",
        description: "Show how long this process has been running",
    },
    run: async ctx => {
        await ctx.reply({
            content: `Process uptime: ${Math.floor(process.uptime())} seconds.`,
        });
    },
});
