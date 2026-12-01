import {
    ActionRowBuilder,
    ChatInputCommandSubcommandBuilder,
} from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("channel")
        .setDescription("Try a channel select menu."),
    run: async ctx => {
        await ctx.reply({
            content: "Choose channels.",
            components: [
                new ActionRowBuilder().addComponents(
                    ctx.client.selectMenus.build("channel.choose"),
                ),
            ],
        });
    },
});
