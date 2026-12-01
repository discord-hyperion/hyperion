import { defineButton, ownerOnly } from "@hyperion-js/core";
import { ButtonStyle, ComponentType } from "discord.js";

const refreshProfile = defineButton({
    template: {
        type: ComponentType.Button,
        style: ButtonStyle.Primary,
        customId: "profile.refresh",
        label: "Refresh profile",
    },
    defer: "update",
    guards: [ownerOnly],
    run: async ctx => {
        const user = await ctx.client.users.fetch(ctx.interaction.user.id, {
            force: true,
        });

        // build() returns a fresh copy, so clicks never mutate the shared template.
        const refresh = ctx.client.buttons.build(refreshProfile.customId);
        const fetchedAt = new Intl.DateTimeFormat("en-SG", {
            timeZone: "Asia/Singapore",
            dateStyle: "medium",
            timeStyle: "medium",
            hour12: false,
        }).format(new Date());

        const timestamp = {
            type: ComponentType.Button,
            style: ButtonStyle.Secondary,
            custom_id: "profile.last-fetched",
            label: `Last fetched: ${fetchedAt} SGT`,
            disabled: true,
        } as const;

        await ctx.interaction.editReply({
            content: `Profile refreshed: ${user.username}`,
            allowedMentions: { parse: [] },
            components: [
                {
                    type: ComponentType.ActionRow,
                    components: [refresh, timestamp],
                },
            ],
        });
    },
});

export default refreshProfile;
