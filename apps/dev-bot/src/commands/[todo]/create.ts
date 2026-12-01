import { randomUUID } from "node:crypto";
import { defineInput, defineSubcommand } from "@hyperion-js/core";
import { ApplicationCommandOptionType } from "discord.js";
import { todos } from "../../database.ts";
import { createTodoSchema } from "./index.ts";

const input = defineInput({
    schema: createTodoSchema,
    resolve: ({ title, deadline, description }) =>
        todos.set({
            id: randomUUID().slice(0, 8),
            title,
            deadline,
            description: description ?? null,
        }),
});

export default defineSubcommand({
    command: {
        name: "create",
        description: "Create a new todo.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "title",
                description: "The title of the todo.",
                required: true,
            },
            {
                type: ApplicationCommandOptionType.String,
                name: "deadline",
                description: "When this todo will expire.",
                required: true,
            },
            {
                type: ApplicationCommandOptionType.String,
                name: "description",
                description: "The description of the todo.",
                required: false,
            },
        ],
    },
    defer: true,
    input,
    run: async ctx => {
        const [issues, value] = ctx.input;

        if (issues) {
            await ctx.reply(issues.map(issue => issue.message).join("\n"));

            return;
        }

        await ctx.reply({
            content: `Created todo ${value.id}: ${value.title}`,
            allowedMentions: { parse: [] },
        });
    },
});
