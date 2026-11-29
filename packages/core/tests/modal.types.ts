import { ModalBuilder, TextInputBuilder } from "@discordjs/builders";
import type { ModalSubmitInteraction } from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type AnyInteraction,
    type ModalContext,
    type ModalHandlerOptions,
    ownerOnly,
} from "../src/index.ts";

export const modalContracts = (ctx: ModalContext) => {
    exactType<ModalSubmitInteraction>()(ctx.interaction);
    ctx.interaction satisfies AnyInteraction;
    exactType<string>()(
        ctx.interaction.components.getTextInputValue("message"),
    );
    ctx.interaction.components.getStringSelectValues(
        "colour",
    ) satisfies readonly string[];

    if (ctx.interaction.isFromMessage()) {
        exactType<string>()(ctx.interaction.message.id);
    }

    const options: ModalHandlerOptions = {
        builder: new ModalBuilder().setCustomId("feedback.submit"),
        guards: [
            ctx => {
                ctx.interaction.components.getTextInputValue(
                    "message",
                ) satisfies string;

                return ownerOnly;
            },
        ],
    };
    const wrongBuilder: ModalHandlerOptions = {
        // @ts-expect-error Modal templates must be ModalBuilder instances.
        builder: new TextInputBuilder().setCustomId("feedback.submit"),
    };
    // @ts-expect-error Modal submissions use the v15 components resolver, not fields.
    ctx.interaction.fields;

    return { options, wrongBuilder };
};
