import { defineSubcommand } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSubcommand({
    command: {
        name: "role",
        description: "Try a role select menu.",
    },
    run: async ctx => {
        await ctx.reply({
            content: "Choose a role.",
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [ctx.client.selectMenus.build("role.choose")],
                },
            ],
        });
    },
});
