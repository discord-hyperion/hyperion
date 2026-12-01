import { defineCommand } from "@hyperion-js/core";

export default defineCommand({
    command: {
        name: "feedback",
        description: "Try a feedback modal.",
    },
    run: async ctx => {
        await ctx.interaction.showModal(
            ctx.client.modals.build("feedback.submit"),
        );
    },
});
