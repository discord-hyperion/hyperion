import {
    ActionRowBuilder,
    ChatInputCommandSubcommandBuilder,
} from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("role")
        .setDescription("Try a role select menu."),
    run: async ctx => {
        await ctx.reply({
            content: "Choose a role.",
            components: [
                new ActionRowBuilder().addComponents(
                    ctx.client.selectMenus.build("role.choose"),
                ),
            ],
        });
    },
});
