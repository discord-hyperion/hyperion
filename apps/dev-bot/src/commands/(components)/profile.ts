import { defineCommand } from "@hyperion-js/core";
import { ButtonStyle, ComponentType } from "discord.js";

export default defineCommand({
    command: {
        name: "profile",
        description: "Try a button that fetches fresh profile data.",
    },
    run: async ctx => {
        await ctx.reply({
            content: "Press refresh to load your profile.",
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [
                        ctx.client.buttons.build("profile.refresh"),
                        {
                            type: ComponentType.Button,
                            style: ButtonStyle.Secondary,
                            custom_id: "profile.last-fetched",
                            label: "Not fetched yet",
                            disabled: true,
                        },
                    ],
                },
            ],
        });
    },
});
