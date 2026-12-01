import type { StandardSchemaV1 } from "@standard-schema/spec";
import {
    type APIModalInteractionResponseCallbackData,
    ComponentType,
    TextInputStyle,
} from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    defineInput,
    defineModal,
    defineParams,
    type ModalContext,
    paramOwner,
} from "../src/index.ts";
import type { ModalRegistry } from "../src/registries/index.ts";

const rename = defineParams({
    id: "ticket.rename",
    keys: ["ticketId", "owner"],
    schema: v.object({ ticketId: v.string(), owner: v.string() }),
});

const input = defineInput({
    schema: v.object({ title: v.string() }),
    resolve: async (
        { title },
        ctx: ModalContext<{ params: typeof rename }>,
    ) => {
        const [issues, params] = ctx.params;

        return { title, ticketId: issues ? undefined : params.ticketId };
    },
});

type RenameContext = ModalContext<{
    input: typeof input;
    params: typeof rename;
}>;

export const RenameTicket = defineModal({
    params: rename,
    template: {
        title: "Rename",
        components: [
            {
                type: ComponentType.Label,
                label: "Title",
                component: {
                    type: ComponentType.TextInput,
                    customId: "title",
                    style: TextInputStyle.Short,
                },
            },
        ],
    },
    input,
    guards: [
        paramOwner("owner"),
        ctx => {
            exactType<RenameContext["params"]>()(ctx.params);
            // @ts-expect-error Guards run before input processing.
            ctx.input;

            return paramOwner("owner");
        },
    ],
    run: async ctx => {
        const [paramIssues, params] = ctx.params;

        if (paramIssues) {
            exactType<undefined>()(params);

            return;
        }

        exactType<string>()(params.ticketId);
        const [inputIssues, value] = ctx.input;
        if (inputIssues) return;

        exactType<string>()(value.title);
        exactType<string | undefined>()(value.ticketId);
    },
});

export const modalParamsContracts = (registry: ModalRegistry) => {
    registry.build(rename, {
        ticketId: "a1b2c3d4",
        owner: "1",
    }) satisfies APIModalInteractionResponseCallbackData;
    registry.build(
        "feedback.submit",
    ) satisfies APIModalInteractionResponseCallbackData;
    // @ts-expect-error Values are typed from the definition's keys.
    registry.build(rename, { ticketId: "a1b2c3d4" });

    // @ts-expect-error A resolver that reads params needs a params handler.
    type _Literal = ModalContext<{ input: typeof input }>;

    const Literal = defineModal({
        // @ts-expect-error Input that reads params makes this a params handler.
        customId: "literal",
        input,
        run: async () => {},
    });

    const Both = defineModal({
        params: rename,
        // @ts-expect-error Params handlers cannot also declare a literal custom ID.
        customId: "ticket.rename",
        run: async () => {},
    });

    const Typo = defineModal({
        params: rename,
        // @ts-expect-error The key must exist in the params.
        guards: [paramOwner("ownr")],
        run: async () => {},
    });

    return [Literal, Both, Typo];
};

export const keysContracts = () => {
    const schema = v.object({
        ticketId: v.string(),
        owner: v.string(),
        page: v.pipe(v.string(), v.toNumber()),
    });

    defineParams({ id: "ok", keys: ["ticketId", "owner", "page"], schema });
    defineParams({
        id: "reordered",
        keys: ["page", "owner", "ticketId"],
        schema,
    });
    // @ts-expect-error Missing from keys: page.
    defineParams({ id: "missing", keys: ["ticketId", "owner"], schema });
    // @ts-expect-error Not in the schema: ownr.
    defineParams({ id: "typo", keys: ["ticketId", "ownr", "page"], schema });
    defineParams({
        id: "record",
        keys: ["anything"],
        schema: v.record(v.string(), v.string()),
    });
    defineParams({
        id: "untyped",
        keys: ["anything"],
        schema: {} as StandardSchemaV1,
    });
};
