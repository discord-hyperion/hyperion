import { defineInput, defineSubcommand } from "@hyperion-js/core";
import { ApplicationCommandOptionType } from "discord.js";
import { todos } from "../../database.ts";
import { getTodoSchema } from "./index.ts";

const input = defineInput({
    schema: getTodoSchema,
    resolve: ({ id }) => ({ todo: todos.get({ id }) }),
});

export default defineSubcommand({
    defer: true,
    input,
    command: {
        name: "get",
        description: "Get a todo by its id.",
        options: [
            {
                type: ApplicationCommandOptionType.String,
                name: "id",
                description: "The id of the todo.",
            },
        ],
    },
    run: async ctx => {
        const [issues, input] = ctx.input;

        if (issues) {
            await ctx.reply(issues.map(issue => issue.message).join("\n"));

            return;
        }

        const { todo } = input;

        await ctx.reply({
            content: todo
                ? `${todo.title}, due ${todo.deadline}`
                : "No todo has that ID.",
            allowedMentions: { parse: [] },
        });
    },
});
