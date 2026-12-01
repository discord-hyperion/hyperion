import {
    ActionRowBuilder,
    ChatInputCommandSubcommandBuilder,
} from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("colour")
        .setDescription("Try a string select menu."),
    run: async ctx => {
        await ctx.reply({
            content: "Choose your favourite colour.",
            components: [
                new ActionRowBuilder().addComponents(
                    ctx.client.selectMenus.build("colour.choose"),
                ),
            ],
        });
    },
});
