import { defineSubcommand } from "@hyperion-js/core";
import { renderComponents } from "@hyperion-js/jsx";
import { ApplicationCommandOptionType } from "discord.js";
import { JsxControls } from "../../views/jsx-controls.tsx";

export default defineSubcommand({
    command: {
        name: "buttons",
        description: "Show JSX-authored buttons with native handler routing.",
        options: [
            {
                type: ApplicationCommandOptionType.Boolean,
                name: "disabled",
                description: "Disable the demo button.",
            },
        ],
    },
    ephemeral: false,
    run: async ctx => {
        const components = renderComponents(
            <JsxControls disabled={ctx.options.disabled ?? false} />,
        );

        await ctx.reply({ content: "JSX button demo", components });
    },
});
