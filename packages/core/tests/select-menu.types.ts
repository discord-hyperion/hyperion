import { ComponentType } from "discord.js";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import type {
    SelectMenuContext,
    SelectMenuHandlerOptions,
    SelectMenuTemplate,
    SelectMenuType,
} from "../src/components/index.ts";

type Expect<Condition extends true> = Condition;

// Every select handler template kind rejects the templates of the other four select types.
type CrossKindTemplates = {
    [Into in SelectMenuType]: {
        [From in Exclude<
            SelectMenuType,
            Into
        >]: SelectMenuTemplate<From> extends SelectMenuTemplate<Into>
            ? From
            : never;
    }[Exclude<SelectMenuType, Into>];
};
export type NoCrossKindTemplates = Expect<
    CrossKindTemplates[SelectMenuType] extends never ? true : false
>;

// Checked by tsc; this function is never invoked at runtime.
export const selectMenuContracts = (
    stringCtx: SelectMenuContext,
    userCtx: SelectMenuContext<{ componentType: ComponentType.UserSelect }>,
    roleCtx: SelectMenuContext<{ componentType: ComponentType.RoleSelect }>,
    mentionableCtx: SelectMenuContext<{
        componentType: ComponentType.MentionableSelect;
    }>,
    channelCtx: SelectMenuContext<{
        componentType: ComponentType.ChannelSelect;
    }>,
) => {
    exactType<string[]>()(stringCtx.interaction.values);
    exactType<string[]>()(channelCtx.interaction.values);
    exactType<string | undefined>()(
        channelCtx.interaction.channels.first()?.id,
    );
    channelCtx.interaction.channels.first()?.type satisfies number | undefined;

    const channel = channelCtx.interaction.channels.first();

    if (channel && "name" in channel) {
        channel.name satisfies string | null | undefined;
    }

    exactType<string | undefined>()(
        userCtx.interaction.users.first()?.username,
    );
    exactType<number>()(userCtx.interaction.members.size);
    exactType<string | undefined>()(roleCtx.interaction.roles.first()?.name);
    exactType<string[]>()(roleCtx.interaction.values);
    exactType<string[]>()(mentionableCtx.interaction.values);
    mentionableCtx.interaction.users.first()?.username satisfies
        | string
        | undefined;
    exactType<string | undefined>()(
        mentionableCtx.interaction.roles.first()?.name,
    );
    exactType<number>()(mentionableCtx.interaction.members.size);

    // @ts-expect-error Mentionable selects do not expose channels.
    mentionableCtx.interaction.channels;

    // @ts-expect-error Role selects do not expose resolved users.
    roleCtx.interaction.users;

    // @ts-expect-error String selects do not expose resolved users.
    stringCtx.interaction.users;

    const userOptions: SelectMenuHandlerOptions<{
        componentType: ComponentType.UserSelect;
    }> = {
        template: { type: ComponentType.UserSelect, customId: "user" },
        guards: [
            ctx => {
                exactType<number>()(ctx.interaction.users.size);
                throw new Error("Type contract only");
            },
        ],
    };
    const stringOptions: SelectMenuHandlerOptions = {
        template: {
            type: ComponentType.StringSelect,
            customId: "string",
            options: [{ label: "A", value: "a" }],
        },
    };

    const roleOptions: SelectMenuHandlerOptions<{
        componentType: ComponentType.RoleSelect;
    }> = {
        template: { type: ComponentType.RoleSelect, customId: "role" },
        guards: [
            ctx => {
                exactType<number>()(ctx.interaction.roles.size);
                throw new Error("Type contract only");
            },
        ],
    };

    const mentionableOptions: SelectMenuHandlerOptions<{
        componentType: ComponentType.MentionableSelect;
    }> = {
        template: {
            type: ComponentType.MentionableSelect,
            customId: "mentionable",
        },
        guards: [
            ctx => {
                exactType<number>()(ctx.interaction.users.size);
                exactType<number>()(ctx.interaction.roles.size);
                throw new Error("Type contract only");
            },
        ],
    };

    const mismatchedTemplate: SelectMenuHandlerOptions<{
        componentType: ComponentType.UserSelect;
    }> = {
        // @ts-expect-error The template must match the declared select type.
        template: { type: ComponentType.RoleSelect, customId: "user" },
    };

    const channelOptions: SelectMenuHandlerOptions<{
        componentType: ComponentType.ChannelSelect;
    }> = {
        template: { type: ComponentType.ChannelSelect, customId: "channel" },
        guards: [
            ctx => {
                exactType<number>()(ctx.interaction.channels.size);
                throw new Error("Type contract only");
            },
        ],
    };
    // @ts-expect-error Channel selects do not expose resolved users.
    channelCtx.interaction.users;
    // @ts-expect-error Channel selects do not expose resolved roles.
    channelCtx.interaction.roles;

    return {
        channelOptions,
        mismatchedTemplate,
        mentionableOptions,
        userOptions,
        stringOptions,
        roleOptions,
    };
};
