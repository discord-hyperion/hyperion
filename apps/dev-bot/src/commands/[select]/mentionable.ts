import { defineSubcommand } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSubcommand({
    command: {
        name: "mentionable",
        description: "Try selecting users and roles together.",
    },
    run: async ctx => {
        await ctx.reply({
            content: "Choose up to five users or roles.",
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        ctx.client.selectMenus.build("mentionable.choose"),
                    ],
                },
            ],
        });
    },
});
