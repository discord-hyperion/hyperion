import { defineParentCommand } from "@hyperion-js/core";
import { InteractionContextType } from "discord.js";

// Role, mentionable, and channel menus need a server.
export default defineParentCommand({
    data: {
        description: "Try each kind of select menu.",
        contexts: [InteractionContextType.Guild],
    },
});
