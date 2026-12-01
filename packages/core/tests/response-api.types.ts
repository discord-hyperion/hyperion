import {
    type APIActionRowComponent,
    type APIComponentInMessageActionRow,
    type APIContainerComponent,
    type APIEmbed,
    type APIFileComponent,
    type APIMediaGalleryComponent,
    type APISectionComponent,
    type APISeparatorComponent,
    type APITextDisplayComponent,
    type APIThumbnailComponent,
    ApplicationCommandType,
    ButtonStyle,
    ComponentType,
    type Message,
    MessageFlags,
    TextInputStyle,
} from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type AutocompleteContext,
    type ButtonContext,
    type CommandContext,
    defineButton,
    defineCommand,
    defineGuard,
    defineInput,
    defineModal,
    defineParentCommand,
    defineSelectMenu,
    defineSubcommand,
    defineSubcommandGroup,
    type ErrorFailure,
    type ErrorResponseHandler,
    type ExecutionStage,
    type InteractionContext,
    type ModalContext,
    type Reply,
    type SelectMenuContext,
} from "../src/index.ts";

export const contextContracts = (
    interactionCtx: InteractionContext,
    commandCtx: CommandContext,
    buttonCtx: ButtonContext,
    selectCtx: SelectMenuContext,
    modalCtx: ModalContext,
    autocompleteCtx: AutocompleteContext,
) => {
    exactType<Reply>()(interactionCtx.reply);
    exactType<Reply>()(commandCtx.reply);
    exactType<Reply>()(buttonCtx.reply);
    exactType<Reply>()(selectCtx.reply);
    exactType<Reply>()(modalCtx.reply);
    exactType<Promise<Message>>()(commandCtx.reply("Pong!"));

    // @ts-expect-error Autocomplete contexts do not have ctx.reply().
    autocompleteCtx.reply;

    defineGuard({
        name: "reply-in-guard",
        description: "Denied",
        run: async ctx => {
            exactType<Promise<Message>>()(ctx.reply("Checking"));

            return false;
        },
        onFail: async ctx => {
            exactType<Promise<Message>>()(ctx.reply("Denied"));
        },
    });
};

export const payloadContracts = async (ctx: CommandContext) => {
    const actionRow: APIActionRowComponent<APIComponentInMessageActionRow> = {
        type: ComponentType.ActionRow,
        components: [
            {
                type: ComponentType.Button,
                custom_id: "ok",
                style: ButtonStyle.Primary,
                label: "OK",
            },
        ],
    };
    const embed: APIEmbed = { description: "Hello" };
    const textDisplay: APITextDisplayComponent = {
        type: ComponentType.TextDisplay,
        content: "Layout",
    };
    const container: APIContainerComponent = {
        type: ComponentType.Container,
        components: [textDisplay],
    };
    const thumbnail: APIThumbnailComponent = {
        type: ComponentType.Thumbnail,
        media: { url: "https://example.com/a.png" },
    };
    const section: APISectionComponent = {
        type: ComponentType.Section,
        components: [textDisplay],
        accessory: thumbnail,
    };
    const gallery: APIMediaGalleryComponent = {
        type: ComponentType.MediaGallery,
        items: [{ media: { url: "https://example.com/a.png" } }],
    };
    const separator: APISeparatorComponent = {
        type: ComponentType.Separator,
    };
    const file: APIFileComponent = {
        type: ComponentType.File,
        file: { url: "attachment://report.txt" },
    };

    // Valid standard payloads
    await ctx.reply("Pong!");
    await ctx.reply({ content: "Pong!" });
    await ctx.reply({ content: "Pong!", ephemeral: false });

    await ctx.reply({
        content: "Pong!",
        embeds: [embed],
        components: [actionRow],
    });

    await ctx.reply({
        content: "Quiet",
        flags: MessageFlags.SuppressEmbeds,
    });

    await ctx.reply({
        content: "Silent",
        flags: "SuppressNotifications",
    });

    await ctx.reply({
        content: "Combined",
        flags: [MessageFlags.SuppressEmbeds, "SuppressNotifications"],
    });

    // Valid layout payloads (auto-detected, no flag needed)
    await ctx.reply({ components: [container] });
    await ctx.reply({ components: [textDisplay], ephemeral: false });

    await ctx.reply({
        components: [section, gallery, separator, file, thumbnail, actionRow],
        flags: ["SuppressNotifications"],
    });

    await ctx.reply({
        components: [{ type: ComponentType.TextDisplay, content: "Raw" }],
    });

    // Valid rendered layout message payloads (as returned by @hyperion-js/jsx renderMessage())
    const rendered: {
        components: (
            | APIContainerComponent
            | APISectionComponent
            | APITextDisplayComponent
            | APIMediaGalleryComponent
            | APISeparatorComponent
            | APIActionRowComponent<APIComponentInMessageActionRow>
        )[];
        flags: readonly ["IsComponentsV2"];
    } = {
        components: [container],
        flags: ["IsComponentsV2"] as const,
    };
    await ctx.reply(rendered);
    await ctx.reply({ ...rendered, ephemeral: false });

    // Rejected Ephemeral flags
    await ctx.reply({
        content: "No",
        // @ts-expect-error Pass ephemeral on the payload, not in flags.
        flags: MessageFlags.Ephemeral,
    });

    await ctx.reply({
        content: "No",
        // @ts-expect-error Pass ephemeral on the payload, not in flags.
        flags: "Ephemeral",
    });

    await ctx.reply({
        content: "No",
        // @ts-expect-error Pass ephemeral on the payload, not in flags.
        flags: ["Ephemeral"],
    });

    await ctx.reply({
        content: "No",
        // @ts-expect-error Pass ephemeral on the payload, not in flags.
        flags: [MessageFlags.SuppressEmbeds, MessageFlags.Ephemeral],
    });

    // Rejected IsComponentsV2 flags
    await ctx.reply({
        content: "No",
        // @ts-expect-error Layout messages are detected, not flagged.
        flags: MessageFlags.IsComponentsV2,
    });

    await ctx.reply({
        content: "No",
        // @ts-expect-error Layout messages are detected, not flagged.
        flags: "IsComponentsV2",
    });

    await ctx.reply({
        content: "No",
        // @ts-expect-error Layout messages are detected, not flagged.
        flags: ["IsComponentsV2"],
    });

    const layoutFlagNum = {
        components: [textDisplay],
        flags: MessageFlags.IsComponentsV2,
    };
    // @ts-expect-error Layout messages are detected, not flagged.
    await ctx.reply(layoutFlagNum);

    const layoutFlagName = {
        components: [textDisplay],
        flags: "IsComponentsV2" as const,
    };
    // @ts-expect-error Layout messages are detected, not flagged.
    await ctx.reply(layoutFlagName);

    const layoutFlagArray = {
        components: [textDisplay],
        flags: [MessageFlags.IsComponentsV2],
    };
    // @ts-expect-error Layout messages are detected, not flagged.
    await ctx.reply(layoutFlagArray);

    // Rejected content or embeds with layout components
    const layoutWithContent = {
        content: "No",
        components: [textDisplay],
    };
    // @ts-expect-error Layout components cannot be combined with content.
    await ctx.reply(layoutWithContent);

    const layoutWithEmbeds = {
        embeds: [embed],
        components: [container],
    };
    // @ts-expect-error Layout components cannot be combined with embeds.
    await ctx.reply(layoutWithEmbeds);

    const mixedWithContent = {
        content: "No",
        components: [actionRow, textDisplay],
    };
    // @ts-expect-error Mixed action rows and layout components cannot take content.
    await ctx.reply(mixedWithContent);

    // @ts-expect-error Rendered layout messages cannot take content.
    await ctx.reply({
        ...rendered,
        content: "No",
    });

    // @ts-expect-error Rendered layout messages cannot take embeds.
    await ctx.reply({
        ...rendered,
        embeds: [embed],
    });

    // Rejected withResponse option
    await ctx.reply({
        content: "No",
        // @ts-expect-error Hyperion owns withResponse on initial replies.
        withResponse: false,
    });
};

export const handlerOptionContracts = () => {
    const schema = v.object({ text: v.string() });

    defineCommand({
        command: { name: "ok", description: "Ok" },
        defer: true,
        ephemeral: false,
        input: { schema },
        run: () => {},
    });
    defineCommand({
        command: { name: "User", type: ApplicationCommandType.User },
        defer: true,
        ephemeral: false,
        run: () => {},
    });
    defineCommand({
        command: { name: "Message", type: ApplicationCommandType.Message },
        defer: true,
        ephemeral: true,
        run: () => {},
    });
    defineSubcommand({
        command: { name: "sub", description: "Sub" },
        defer: true,
        ephemeral: false,
        run: () => {},
    });
    defineButton({
        customId: "btn",
        defer: "update",
        ephemeral: false,
        run: () => {},
    });
    defineSelectMenu({
        template: {
            type: ComponentType.StringSelect,
            customId: "sel",
            options: [{ label: "A", value: "a" }],
        },
        defer: "update",
        ephemeral: true,
        run: () => {},
    });
    defineModal({
        template: {
            customId: "mod",
            title: "Modal",
            components: [
                {
                    type: ComponentType.Label,
                    label: "Text",
                    component: {
                        type: ComponentType.TextInput,
                        customId: "text",
                        style: TextInputStyle.Short,
                    },
                },
            ],
        },
        defer: "update",
        ephemeral: false,
        run: () => {},
    });

    // Commands and subcommands reject defer: "update"
    defineCommand({
        command: { name: "bad", description: "Bad" },
        // @ts-expect-error Commands cannot defer with "update".
        defer: "update",
        run: () => {},
    });
    defineSubcommand({
        command: { name: "bad", description: "Bad" },
        // @ts-expect-error Subcommands cannot defer with "update".
        defer: "update",
        run: () => {},
    });

    // Input rejects defer
    defineInput({
        schema,
        // @ts-expect-error Deferral lives on the handler, not input.
        defer: true,
    });
    defineCommand({
        command: { name: "bad-input", description: "Bad" },
        input: {
            schema,
            // @ts-expect-error Deferral lives on the handler, not input.
            defer: true,
        },
        run: () => {},
    });

    // Parent and group definitions reject defer and ephemeral
    defineParentCommand({
        command: { name: "parent", description: "Parent" },
        // @ts-expect-error Parent definitions cannot set defer.
        defer: true,
    });
    defineParentCommand({
        command: { name: "parent", description: "Parent" },
        // @ts-expect-error Parent definitions cannot set ephemeral.
        ephemeral: false,
    });
    defineSubcommandGroup({
        command: { name: "group", description: "Group" },
        // @ts-expect-error Group definitions cannot set defer.
        defer: true,
    });
    defineSubcommandGroup({
        command: { name: "group", description: "Group" },
        // @ts-expect-error Group definitions cannot set ephemeral.
        ephemeral: false,
    });
};

export const errorResponseContracts: ErrorResponseHandler = async (
    ctx,
    failure,
) => {
    exactType<InteractionContext>()(ctx);
    exactType<ErrorFailure>()(failure);

    if (failure.kind === "unavailable") {
        await ctx.reply("Gone");
    } else if (failure.kind === "rejected") {
        exactType<string>()(failure.guard.name);
        exactType<string>()(failure.guard.description);
        await ctx.reply(failure.guard.description);
    } else {
        exactType<"failed">()(failure.kind);
        exactType<ExecutionStage>()(failure.stage);
        exactType<unknown>()(failure.error);
        await ctx.reply(`Failed in ${failure.stage}`);
    }
};
