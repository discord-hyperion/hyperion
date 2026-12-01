import { defineCommand } from "@hyperion-js/core";
import { ApplicationCommandOptionType } from "discord.js";

const topics = [
    {
        name: "Slash commands",
        value: "commands",
        description: "Define commands with discord.js data and a run method.",
    },
    {
        name: "Buttons",
        value: "buttons",
        description: "Route message buttons by exact custom ID.",
    },
    {
        name: "Select menus",
        value: "select-menus",
        description:
            "Handle string, user, role, mentionable, and channel selections.",
    },
    {
        name: "Modals",
        value: "modals",
        description: "Process submitted form components in a modal handler.",
    },
    {
        name: "Guards",
        value: "guards",
        description: "Run ordered checks before executing handlers.",
    },
    {
        name: "Logging",
        value: "logging",
        description: "Use the scoped context logger for structured logs.",
    },
] as const;

export default defineCommand({
    command: {
        name: "topic",
        description: "Explore a Hyperion topic with autocomplete.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "query",
                description: "Search for a topic",
                required: true,
                autocomplete: true,
            },
        ],
    },
    autocomplete: async ctx => {
        if (ctx.focused.name !== "query") {
            await ctx.interaction.respond([]);

            return;
        }

        const query = ctx.focused.value.toLowerCase();
        const matches = topics.filter(
            topic =>
                topic.name.toLowerCase().includes(query) ||
                topic.value.includes(query),
        );

        await ctx.interaction.respond(
            matches.slice(0, 25).map(({ name, value }) => ({ name, value })),
        );
    },
    run: async ctx => {
        const topic = topics.find(topic => topic.value === ctx.options.query);

        await ctx.reply({
            content: topic
                ? `${topic.name}: ${topic.description}`
                : "That topic is not available. Choose a suggested topic.",
            allowedMentions: { parse: [] },
        });
    },
});
