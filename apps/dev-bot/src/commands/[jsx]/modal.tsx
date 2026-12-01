import { defineSubcommand } from "@hyperion-js/core";
import { renderModal } from "@hyperion-js/jsx";
import { TodoForm } from "../../views/todo-form.tsx";

export default defineSubcommand({
    command: {
        name: "modal",
        description: "Open a personalized JSX todo form.",
    },
    run: async ctx => {
        await ctx.interaction.showModal(renderModal(<TodoForm />));
    },
});
