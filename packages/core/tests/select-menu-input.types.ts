import {
    ChatInputCommandBuilder,
    StringSelectMenuBuilder,
} from "@discordjs/builders";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type {
    ComponentType,
    StringSelectMenuInteraction,
    UserSelectMenuInteraction,
} from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type ButtonContext,
    defineCommand,
    defineInput,
    defineModal,
    defineParams,
    defineSelectMenu,
    type ModalContext,
    type SelectMenuContext,
    type SelectMenuHandlerOptions,
} from "../src/index.ts";

const priority = defineInput({
    schema: v.pipe(v.array(v.picklist(["low", "high"])), v.length(1)),
    defer: "update",
});

const ticket = defineParams({
    id: "ticket.assign",
    keys: ["ticketId"],
    schema: v.object({ ticketId: v.string() }),
});

const assignee = defineInput({
    schema: v.array(v.string()),
    resolve: (
        ids,
        ctx: SelectMenuContext<{
            componentType: ComponentType.UserSelect;
            params: typeof ticket;
        }>,
    ) => {
        exactType<UserSelectMenuInteraction>()(ctx.interaction);
        ctx.params satisfies unknown;
        // @ts-expect-error Resolvers run before the handler sees input.
        ctx.input;

        return ctx.interaction.users.get(ids[0] ?? "");
    },
});

type Priority = { input: typeof priority };

export const PriorityMenu = defineSelectMenu({
    componentType: 3 as ComponentType.StringSelect,
    customId: "todo.priority",
    input: priority,
    guards: [
        ctx => {
            exactType<StringSelectMenuInteraction>()(ctx.interaction);
            // @ts-expect-error Guards run before input.
            ctx.input;
            throw new Error("Type-only fixture");
        },
    ],
    run: async ctx => {
        const [issues, value] = ctx.input;

        if (issues) {
            exactType<readonly StandardSchemaV1.Issue[]>()(issues);

            return;
        }

        exactType<("low" | "high")[]>()(value);
        // @ts-expect-error Input is readonly.
        ctx.input = [null, value];
    },
});

export const AssignMenu = defineSelectMenu({
    componentType: 5 as ComponentType.UserSelect,
    params: ticket,
    input: assignee,
    run: async ctx => {
        const [, params] = ctx.params;
        const [issues, user] = ctx.input;
        if (issues || !params) return;
        exactType<string>()(params.ticketId);
        exactType<string | undefined>()(user?.username);
    },
});

export const specContracts = (plain: SelectMenuContext) => {
    exactType<StringSelectMenuInteraction>()(plain.interaction);
    // @ts-expect-error Plain select contexts have no input.
    plain.input;
    // @ts-expect-error A misspelled key is rejected, not ignored.
    type _SelectTypo = SelectMenuContext<{ inptu: typeof priority }>;
    // @ts-expect-error A misspelled key is rejected, not ignored.
    type _ModalTypo = ModalContext<{ parms: typeof ticket }>;
    // @ts-expect-error Buttons take no input.
    type _ButtonInput = ButtonContext<{ input: typeof priority }>;
    const both = {
        customId: "todo.priority",
        componentType: 3 as ComponentType.StringSelect,
        builder: new StringSelectMenuBuilder().setCustomId("todo.priority"),
        input: priority,
    };
    // @ts-expect-error A template supplies the custom ID, so customId is rejected.
    both satisfies SelectMenuHandlerOptions<Priority>;
    // @ts-expect-error The resolver needs a user select with params.
    type _WrongMenu = SelectMenuContext<{ input: typeof assignee }>;

    const MissingInput = defineSelectMenu({
        componentType: 3 as ComponentType.StringSelect,
        customId: "todo.priority",
        run: async ctx => {
            // @ts-expect-error A handler without input has no ctx.input.
            void ctx.input;
        },
    });

    const UpdateModal = defineModal({
        customId: "todo.rename",
        input: priority,
        run: async () => {},
    });

    return [MissingInput, UpdateModal];
};

const updateCommand = defineInput({
    schema: v.object({ name: v.string() }),
    defer: "update",
});

export const commandContracts = () =>
    defineCommand({
        builder: new ChatInputCommandBuilder(),
        // @ts-expect-error Commands have no message to update.
        input: updateCommand,
        run: () => {},
    });
