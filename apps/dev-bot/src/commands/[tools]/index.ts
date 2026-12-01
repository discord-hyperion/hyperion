import { defineParentCommand } from "@hyperion-js/core";
import { InteractionContextType } from "discord.js";

export default defineParentCommand({
    data: {
        description: "Useful development utilities.",
        contexts: [InteractionContextType.Guild],
    },
});
