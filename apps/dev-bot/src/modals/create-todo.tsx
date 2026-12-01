import { defineInput, defineModal } from "@hyperion-js/core";
import { renderModal } from "@hyperion-js/jsx";
import * as v from "valibot";
import { TodoForm } from "../views/todo-form.tsx";

const input = defineInput({
    schema: v.object({
        name: v.pipe(
            v.string(),
            v.trim(),
            v.minLength(1, "Name must not be blank."),
        ),
        description: v.optional(v.string(), ""),
    }),
});

export default defineModal({
    template: renderModal(<TodoForm />),
    defer: true,
    input,
    run: async ctx => {
        const [issues, value] = ctx.input;

        if (issues) {
            await ctx.reply({
                content: issues.map(issue => issue.message).join("\n"),
                allowedMentions: { parse: [] },
            });

            return;
        }

        const { name, description } = value;

        await ctx.reply({
            content: `Received a todo name of ${name.length} characters and description of ${description.length} characters. This demo does not store submissions.`,
            allowedMentions: { parse: [] },
        });
    },
});
