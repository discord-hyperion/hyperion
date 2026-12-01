import { defineSelectMenu } from "@hyperion-js/core";
import { ComponentType } from "discord.js";

export default defineSelectMenu({
    template: {
        type: ComponentType.RoleSelect,
        customId: "role.choose",
        placeholder: "Choose a role",
        minValues: 1,
        maxValues: 1,
    },
    run: async ctx => {
        const roleNames = ctx.interaction.roles.map(role => role.name);

        await ctx.interaction.update({
            content: `Selected roles: ${roleNames.join(", ") || "None"}.`,
            allowedMentions: { parse: [] },
        });
    },
});
