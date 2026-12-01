import { defineSubcommand } from "@hyperion-js/core";
import { ApplicationCommandOptionType } from "discord.js";

export default defineSubcommand({
    command: {
        name: "echo",
        description: "Repeat a message privately.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "text",
                description: "Text to repeat",
                required: true,
                maxLength: 200,
                autocomplete: true,
            },
        ],
    },
    autocomplete: async ctx => {
        if (ctx.focused.name !== "text") return;

        await ctx.interaction.respond(
            ["Hello!", "Welcome!", "Thanks for trying Hyperion!"]
                .filter(text =>
                    text
                        .toLowerCase()
                        .includes(ctx.focused.value.toLowerCase()),
                )
                .map(text => ({ name: text, value: text })),
        );
    },
    run: async ctx => {
        await ctx.reply({
            content: ctx.options.text,
            allowedMentions: { parse: [] },
        });
    },
});
