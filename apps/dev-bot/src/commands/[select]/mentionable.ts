import {
    ActionRowBuilder,
    ChatInputCommandSubcommandBuilder,
} from "@discordjs/builders";
import { defineSubcommand } from "@hyperion-js/core";

export default defineSubcommand({
    builder: new ChatInputCommandSubcommandBuilder()
        .setName("mentionable")
        .setDescription("Try selecting users and roles together."),
    run: async ctx => {
        await ctx.reply({
            content: "Choose up to five users or roles.",
            components: [
                new ActionRowBuilder().addComponents(
                    ctx.client.selectMenus.build("mentionable.choose"),
                ),
            ],
        });
    },
});
