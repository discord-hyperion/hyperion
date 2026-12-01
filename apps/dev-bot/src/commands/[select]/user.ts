import {
    ActionRowBuilder,
    ChatInputCommandSubcommandBuilder,
} from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("user")
        .setDescription("Try a user select menu."),
    run: async ctx => {
        await ctx.reply({
            content: "Choose a user.",
            components: [
                new ActionRowBuilder().addComponents(
                    ctx.client.selectMenus.build("user.choose"),
                ),
            ],
        });
    },
});
