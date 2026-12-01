import { defineSubcommand } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSubcommand({
    command: {
        name: "colour",
        description: "Try a string select menu.",
    },
    run: async ctx => {
        await ctx.reply({
            content: "Choose your favourite colour.",
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [ctx.client.selectMenus.build("colour.choose")],
                },
            ],
        });
    },
});
