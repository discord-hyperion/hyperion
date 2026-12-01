import { ComponentType, type UserSelectMenuInteraction } from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    defineButton,
    defineParams,
    defineSelectMenu,
    paramOwner,
    type SelectMenuContext,
} from "../src/index.ts";

const assign = defineParams({
    id: "ticket.assign",
    keys: ["ticketId", "owner"],
    schema: v.object({ ticketId: v.string(), owner: v.string() }),
});

const counted = defineParams({
    id: "counted",
    keys: ["owner"],
    schema: v.object({ owner: v.pipe(v.string(), v.toNumber()) }),
});

export const Assign = defineSelectMenu({
    componentType: ComponentType.UserSelect,
    params: assign,
    guards: [paramOwner("owner")],
    run: async ctx => {
        exactType<UserSelectMenuInteraction>()(ctx.interaction);
        const [issues, params] = ctx.params;

        if (issues) {
            exactType<undefined>()(params);

            return;
        }

        exactType<string>()(params.ticketId);
        // @ts-expect-error Params come from schema output.
        params.missing;
    },
});

export const selectContracts = (plain: SelectMenuContext) => {
    // @ts-expect-error Literal select contexts carry no params.
    plain.params;
    // @ts-expect-error A template is optional, so it may be undefined.
    Assign.template.type;

    const DuplicateKind = defineSelectMenu({
        componentType: ComponentType.RoleSelect,
        params: assign,
        // @ts-expect-error Select menus with a template omit componentType.
        template: {
            type: ComponentType.UserSelect,
            placeholder: "Assign",
        },
        run: async () => {},
    });

    const Both = defineSelectMenu({
        componentType: ComponentType.UserSelect,
        params: assign,
        // @ts-expect-error Params handlers cannot also declare a literal custom ID.
        customId: "ticket.assign",
        run: async () => {},
    });

    const WithTemplate = defineSelectMenu({
        params: assign,
        template: {
            type: ComponentType.UserSelect,
            placeholder: "Assign",
        },
        run: async ctx => {
            exactType<UserSelectMenuInteraction>()(ctx.interaction);
        },
    });

    return [DuplicateKind, Both, WithTemplate];
};

export const paramOwnerContracts = () => {
    const Typo = defineButton({
        params: assign,
        // @ts-expect-error The key must exist in the params.
        guards: [paramOwner("ownr")],
        run: async () => {},
    });

    const NotAString = defineButton({
        params: counted,
        // @ts-expect-error The owner param must be a string.
        guards: [paramOwner("owner")],
        run: async () => {},
    });

    return [Typo, NotAString];
};
