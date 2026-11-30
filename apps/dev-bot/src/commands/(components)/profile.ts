import {
    ActionRowBuilder,
    ChatInputCommandBuilder,
    SecondaryButtonBuilder,
} from "@discordjs/builders";
import { defineCommand } from "@hyperion-js/core";

export default defineCommand({
    builder: new ChatInputCommandBuilder()
        .setName("profile")
        .setDescription("Try a button that fetches fresh profile data."),
    run: async ctx => {
        await ctx.reply({
            content: "Press refresh to load your profile.",
            components: [
                new ActionRowBuilder().addComponents(
                    ctx.client.buttons.build("profile.refresh"),
                    new SecondaryButtonBuilder()
                        .setCustomId("profile.last-fetched")
                        .setLabel("Not fetched yet")
                        .setDisabled(true),
                ),
            ],
        });
    },
});
