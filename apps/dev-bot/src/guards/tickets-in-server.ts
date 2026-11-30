import { defineGuard, type InteractionContext } from "@hyperion-js/core";

/**
 * Like the built-in guildOnly, but with its own ephemeral response, to show
 * onFail().
 */
export const ticketsInServer = defineGuard<InteractionContext>({
    name: "tickets-in-server",
    description: "Use this in a server.",
    run: ctx => ctx.interaction.inGuild(),
    onFail: async ctx => {
        await ctx.reply({
            content: "Tickets belong to a server. Run this there instead.",
            ephemeral: true,
        });
    },
});
