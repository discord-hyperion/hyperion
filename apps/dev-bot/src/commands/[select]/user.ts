import { defineSubcommand } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSubcommand({
    command: {
        name: "user",
        description: "Try a user select menu.",
    },
    run: async ctx => {
        await ctx.reply({
            content: "Choose a user.",
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [ctx.client.selectMenus.build("user.choose")],
                },
            ],
        });
    },
});
