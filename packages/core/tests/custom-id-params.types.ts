import { ButtonStyle, ComponentType } from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type ButtonContext,
    type ButtonHandler,
    defineButton,
    defineParams,
    type ParamsDefinition,
} from "../src/index.ts";

const params = defineParams({
    id: "todo.done",
    keys: ["owner", "page"],
    schema: v.object({
        owner: v.string(),
        page: v.pipe(v.string(), v.toNumber()),
    }),
});

export const encoderContracts = () => {
    exactType<string>()(params({ owner: "1", page: 2 }));
    params({ owner: "1", page: true });
    // @ts-expect-error Every declared key is required.
    params({ owner: "1" });
    // @ts-expect-error Undeclared keys are rejected.
    params({ owner: "1", page: 2, extra: 1 });
    // @ts-expect-error Objects cannot be encoded.
    params({ owner: {}, page: 2 });
    params satisfies ParamsDefinition;
};

const WithParams = defineButton({
    params,
    run: async ctx => {
        const [issues, value] = ctx.params;

        if (issues) {
            exactType<undefined>()(value);

            return;
        }

        exactType<string>()(value.owner);
        exactType<number>()(value.page);
        // @ts-expect-error Params come from schema output.
        value.missing;
    },
});

export const handlerContracts = (plain: ButtonContext) => {
    WithParams satisfies ButtonHandler<{ params: typeof params }>;
    // @ts-expect-error Literal handler contexts carry no params.
    plain.params;
    // @ts-expect-error A template is optional, so it may be undefined.
    WithParams.template.type;
};

export const Literal = defineButton({
    template: {
        type: ComponentType.Button,
        customId: "x",
        style: ButtonStyle.Primary,
        label: "x",
    },
    run: async () => {},
});

export const exclusiveOptions = () => {
    const Both = defineButton({
        params,
        // @ts-expect-error Params handlers cannot also declare a literal custom ID.
        customId: "x",
        run: async () => {},
    });

    return Both;
};
