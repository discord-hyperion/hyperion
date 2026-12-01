import { defineSubcommand } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSubcommand({
    command: {
        name: "channel",
        description: "Try a channel select menu.",
    },
    run: async ctx => {
        await ctx.reply({
            content: "Choose channels.",
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        ctx.client.selectMenus.build("channel.choose"),
                    ],
                },
            ],
        });
    },
});
