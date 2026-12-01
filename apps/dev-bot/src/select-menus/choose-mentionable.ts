import { defineSelectMenu } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSelectMenu({
    template: {
        type: ComponentType.MentionableSelect,
        customId: "mentionable.choose",
        placeholder: "Choose users or roles",
        minValues: 0,
        maxValues: 5,
    },
    run: async ctx => {
        const { values, users, roles } = ctx.interaction;
        const names = values.map(
            id => users.get(id)?.username ?? roles.get(id)?.name ?? id,
        );

        await ctx.interaction.update({
            content: `Selected: ${names.join(", ") || "None"}.`,
            allowedMentions: { parse: [] },
        });
    },
});
