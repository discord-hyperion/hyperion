import { defineModal } from "@hyperion-js/core";
import { ComponentType, TextInputStyle } from "discord.js";

export default defineModal({
    template: {
        customId: "feedback.submit",
        title: "Feedback",
        components: [
            {
                type: ComponentType.Label,
                label: "Your feedback",
                component: {
                    type: ComponentType.TextInput,
                    customId: "feedback.message",
                    style: TextInputStyle.Paragraph,
                    required: true,
                    maxLength: 1_000,
                },
            },
        ],
    },
    run: async ctx => {
        const message =
            ctx.interaction.components.getTextInputValue("feedback.message");

        await ctx.reply({
            content: `Received ${message.length} characters of feedback. This demo does not store submissions.`,
            allowedMentions: { parse: [] },
        });
    },
});
