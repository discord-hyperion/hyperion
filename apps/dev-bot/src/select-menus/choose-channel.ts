import { defineSelectMenu } from "@hyperion-js/core";
import { ChannelType, ComponentType } from "discord.js";

export default defineSelectMenu({
    template: {
        type: ComponentType.ChannelSelect,
        customId: "channel.choose",
        placeholder: "Choose text or voice channels",
        channelTypes: [ChannelType.GuildText, ChannelType.GuildVoice],
        minValues: 0,
        maxValues: 5,
    },
    run: async ctx => {
        const names = ctx.interaction.values.map(id => {
            const channel = ctx.interaction.channels.get(id);

            return channel && "name" in channel ? (channel.name ?? id) : id;
        });

        await ctx.interaction.update({
            content: `Selected channels: ${names.join(", ") || "None"}.`,
            allowedMentions: { parse: [] },
        });
    },
});
