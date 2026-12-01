import { defineSubcommand } from "@hyperion-js/core";
import { Embed, renderEmbed } from "@hyperion-js/jsx";
export default defineSubcommand({
    command: {
        name: "show",
        description: "JSX embed",
    },
    run: async ctx => {
        await ctx.interaction.reply({
            embeds: [
                renderEmbed(
                    <Embed>
                        <Embed.Title>TSX handler</Embed.Title>
                    </Embed>,
                ),
            ],
        });
    },
});
