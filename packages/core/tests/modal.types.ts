import {
    ComponentType,
    type ModalSubmitInteraction,
    TextInputStyle,
} from "discord.js";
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
        template: {
            customId: "feedback.submit",
            title: "Feedback",
            components: [
                {
                    type: ComponentType.Label,
                    label: "Message",
                    component: {
                        type: ComponentType.TextInput,
                        customId: "message",
                        style: TextInputStyle.Short,
                    },
                },
            ],
        },
        guards: [
            ctx => {
                ctx.interaction.components.getTextInputValue(
                    "message",
                ) satisfies string;

                return ownerOnly;
            },
        ],
    };
    const wrongTemplate: ModalHandlerOptions = {
        template: {
            // @ts-expect-error Modal templates must be modal data, not text input data.
            type: ComponentType.TextInput,
            customId: "feedback.submit",
            style: TextInputStyle.Short,
        },
    };
    // @ts-expect-error Modal submissions use the v15 components resolver, not fields.
    ctx.interaction.fields;

    return { options, wrongTemplate };
};
