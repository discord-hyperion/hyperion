import { defineSubcommand } from "@hyperion-js/core";
import { ActionRow, renderComponents } from "@hyperion-js/jsx";
import { ApplicationCommandOptionType } from "discord.js";
import { JsxPriority } from "../../views/jsx-priority.tsx";

export default defineSubcommand({
    command: {
        name: "select",
        description: "Show a JSX-authored priority select menu.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "priority",
                description: "Initially selected priority.",
                choices: [
                    { name: "Low", value: "low" },
                    { name: "High", value: "high" },
                ],
            },
            {
                type: ApplicationCommandOptionType.Boolean,
                name: "disabled",
                description: "Disable the menu.",
            },
        ],
    },
    ephemeral: false,
    run: async ctx => {
        const current = ctx.options.priority ?? "low";
        const disabled = ctx.options.disabled ?? false;
        const components = renderComponents(
            <ActionRow>
                <JsxPriority current={current} disabled={disabled} />
            </ActionRow>,
        );

        await ctx.reply({
            content: "JSX string-select demo",
            components,
        });
    },
});
