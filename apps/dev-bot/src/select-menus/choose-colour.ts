import { defineInput, defineSelectMenu } from "@hyperion-js/core";
import { ComponentType } from "discord.js";
import * as v from "valibot";

// The values come from the client, so a stale or forged pick is checked here.
const input = defineInput({
    schema: v.pipe(v.array(v.picklist(["blue", "green", "red"])), v.length(1)),
});

export default defineSelectMenu({
    template: {
        type: ComponentType.StringSelect,
        customId: "colour.choose",
        placeholder: "Choose a colour",
        options: [
            { label: "Blue", value: "blue" },
            { label: "Green", value: "green" },
            { label: "Red", value: "red" },
        ],
    },
    input,
    run: async ctx => {
        const [issues, colours] = ctx.input;

        if (issues) {
            await ctx.reply("That colour isn't on the list.");

            return;
        }

        await ctx.interaction.update({
            content: `You chose ${colours[0]}.`,
            allowedMentions: { parse: [] },
        });
    },
});
