import {
    ActionRowBuilder,
    ChatInputCommandBuilder,
    ChatInputCommandSubcommandBuilder,
    ChatInputCommandSubcommandGroupBuilder,
    ContainerBuilder,
    EmbedBuilder,
    FileBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageContextCommandBuilder,
    ModalBuilder,
    PrimaryButtonBuilder,
    SectionBuilder,
    SeparatorBuilder,
    StringSelectMenuBuilder,
    TextDisplayBuilder,
    ThumbnailBuilder,
    UserContextCommandBuilder,
} from "@discordjs/builders";
import { ComponentType, type Message, MessageFlags } from "discord.js";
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
    const actionRow = new ActionRowBuilder().addComponents(
        new PrimaryButtonBuilder().setCustomId("ok").setLabel("OK"),
    );
    const embed = new EmbedBuilder().setDescription("Hello");
    const textDisplay = new TextDisplayBuilder().setContent("Layout");
    const container = new ContainerBuilder().addTextDisplayComponents(
        textDisplay,
    );
    const section = new SectionBuilder()
        .addTextDisplayComponents(textDisplay)
        .setThumbnailAccessory(
            new ThumbnailBuilder().setURL("https://example.com/a.png"),
        );
    const gallery = new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL("https://example.com/a.png"),
    );
    const separator = new SeparatorBuilder();
    const file = new FileBuilder().setURL("attachment://report.txt");
    const thumbnail = new ThumbnailBuilder().setURL(
        "https://example.com/a.png",
    );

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
            | ContainerBuilder
            | SectionBuilder
            | TextDisplayBuilder
            | MediaGalleryBuilder
            | SeparatorBuilder
            | ActionRowBuilder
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
        builder: new ChatInputCommandBuilder()
            .setName("ok")
            .setDescription("Ok"),
        defer: true,
        ephemeral: false,
        input: { schema },
        run: () => {},
    });
    defineCommand({
        builder: new UserContextCommandBuilder().setName("User"),
        defer: true,
        ephemeral: false,
        run: () => {},
    });
    defineCommand({
        builder: new MessageContextCommandBuilder().setName("Message"),
        defer: true,
        ephemeral: true,
        run: () => {},
    });
    defineSubcommand({
        builder: new ChatInputCommandSubcommandBuilder()
            .setName("sub")
            .setDescription("Sub"),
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
        componentType: ComponentType.StringSelect,
        builder: new StringSelectMenuBuilder().setCustomId("sel"),
        defer: "update",
        ephemeral: true,
        run: () => {},
    });
    defineModal({
        builder: new ModalBuilder().setCustomId("mod"),
        defer: "update",
        ephemeral: false,
        run: () => {},
    });

    // Commands and subcommands reject defer: "update"
    defineCommand({
        builder: new ChatInputCommandBuilder()
            .setName("bad")
            .setDescription("Bad"),
        // @ts-expect-error Commands cannot defer with "update".
        defer: "update",
        run: () => {},
    });
    defineSubcommand({
        builder: new ChatInputCommandSubcommandBuilder()
            .setName("bad")
            .setDescription("Bad"),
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
        builder: new ChatInputCommandBuilder()
            .setName("bad-input")
            .setDescription("Bad"),
        input: {
            schema,
            // @ts-expect-error Deferral lives on the handler, not input.
            defer: true,
        },
        run: () => {},
    });

    // Parent and group definitions reject defer and ephemeral
    defineParentCommand({
        builder: new ChatInputCommandBuilder()
            .setName("parent")
            .setDescription("Parent"),
        // @ts-expect-error Parent definitions cannot set defer.
        defer: true,
    });
    defineParentCommand({
        builder: new ChatInputCommandBuilder()
            .setName("parent")
            .setDescription("Parent"),
        // @ts-expect-error Parent definitions cannot set ephemeral.
        ephemeral: false,
    });
    defineSubcommandGroup({
        builder: new ChatInputCommandSubcommandGroupBuilder()
            .setName("group")
            .setDescription("Group"),
        // @ts-expect-error Group definitions cannot set defer.
        defer: true,
    });
    defineSubcommandGroup({
        builder: new ChatInputCommandSubcommandGroupBuilder()
            .setName("group")
            .setDescription("Group"),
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
