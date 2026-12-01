import {
    type APIButtonComponentWithCustomId,
    type APIModalInteractionResponseCallbackData,
    type APIRole,
    type APISelectMenuComponent,
    ApplicationCommandOptionType,
    type Attachment,
    ButtonStyle,
    ChannelType,
    type CommandInteractionOption,
    ComponentType,
    type Role,
    type TextChannel,
    TextInputStyle,
    type User,
    type UserSelectMenuInteraction,
} from "discord.js";
import * as v from "valibot";
import { exactType } from "../../../tests/fixtures/type-assertions.ts";
import {
    type ButtonRegistry,
    defineButton,
    defineCommand,
    defineGuard,
    defineModal,
    defineParams,
    defineParentCommand,
    defineSelectMenu,
    defineSubcommand,
    defineSubcommandGroup,
    type ModalRegistry,
    type ReplyPayload,
    type SelectMenuRegistry,
} from "../src/index.ts";

// ---------------------------------------------------------------------------
// Commands & subcommands: ctx.options and autocomplete ctx.focused / ctx.options
// ---------------------------------------------------------------------------

export const fullCommand = defineCommand({
    command: {
        name: "search",
        description: "Search everything",
        options: [
            {
                name: "query",
                description: "Search query",
                type: ApplicationCommandOptionType.String,
                required: true,
                autocomplete: true,
            },
            {
                name: "priority",
                description: "Priority level",
                type: ApplicationCommandOptionType.String,
                required: true,
                choices: [
                    { name: "Low", value: "low" },
                    { name: "High", value: "high" },
                ],
            },
            {
                name: "limit",
                description: "Max results",
                type: ApplicationCommandOptionType.Integer,
                autocomplete: true,
            },
            {
                name: "weight",
                description: "Weight",
                type: ApplicationCommandOptionType.Number,
                choices: [
                    { name: "Half", value: 0.5 },
                    { name: "Full", value: 1 },
                ],
            },
            {
                name: "archived",
                description: "Include archived",
                type: ApplicationCommandOptionType.Boolean,
                required: true,
            },
            {
                name: "author",
                description: "Filter by user",
                type: ApplicationCommandOptionType.User,
                required: true,
            },
            {
                name: "channel",
                description: "Filter by text channel",
                type: ApplicationCommandOptionType.Channel,
                channelTypes: [ChannelType.GuildText],
            },
            {
                name: "role",
                description: "Filter by role",
                type: ApplicationCommandOptionType.Role,
            },
            {
                name: "target",
                description: "Filter by mentionable",
                type: ApplicationCommandOptionType.Mentionable,
            },
            {
                name: "file",
                description: "Attachment",
                type: ApplicationCommandOptionType.Attachment,
                required: true,
            },
        ],
    },
    guards: [
        ctx => {
            exactType<string>()(ctx.options.query);
            exactType<"low" | "high">()(ctx.options.priority);

            return defineGuard({
                name: "uses-options",
                description: "Guards see typed options",
                run: () => true,
            });
        },
    ],
    input: {
        schema: v.object({ query: v.string() }),
        resolve: ({ query }, ctx) => {
            exactType<"low" | "high">()(ctx.options.priority);
            exactType<User>()(ctx.options.author);

            return { query, author: ctx.options.author };
        },
    },
    autocomplete: ctx => {
        if (ctx.focused.name === "query") {
            exactType<ApplicationCommandOptionType.String>()(ctx.focused.type);
            exactType<string>()(ctx.focused.value);
        } else {
            exactType<"limit">()(ctx.focused.name);
            exactType<ApplicationCommandOptionType.Integer>()(ctx.focused.type);
            exactType<string>()(ctx.focused.value);
        }

        // Autocomplete options are all optional; entity options are raw snowflake IDs.
        exactType<string | undefined>()(ctx.options.query);
        exactType<"low" | "high" | undefined>()(ctx.options.priority);
        exactType<number | undefined>()(ctx.options.limit);
        exactType<0.5 | 1 | undefined>()(ctx.options.weight);
        exactType<boolean | undefined>()(ctx.options.archived);
        exactType<string | undefined>()(ctx.options.author);
        exactType<string | undefined>()(ctx.options.channel);
        exactType<string | undefined>()(ctx.options.file);
    },
    run: ctx => {
        exactType<string>()(ctx.options.query);
        exactType<"low" | "high">()(ctx.options.priority);
        exactType<number | undefined>()(ctx.options.limit);
        exactType<0.5 | 1 | undefined>()(ctx.options.weight);
        exactType<boolean>()(ctx.options.archived);
        exactType<User>()(ctx.options.author);
        exactType<Role | APIRole | undefined>()(ctx.options.role);
        exactType<
            | NonNullable<CommandInteractionOption["member" | "role" | "user"]>
            | undefined
        >()(ctx.options.target);
        exactType<Attachment>()(ctx.options.file);

        // Channel narrowed by channelTypes includes TextChannel.
        const textChannel: TextChannel | undefined =
            ctx.options.channel && "send" in ctx.options.channel
                ? ctx.options.channel
                : undefined;
        void textChannel;

        // @ts-expect-error Unknown option name is rejected.
        void ctx.options.missing;
    },
});

export const optionlessCommand = defineCommand({
    command: {
        name: "ping",
        description: "Pong",
    },
    run: ctx => {
        // @ts-expect-error Commands without options have no ctx.options.
        void ctx.options;
    },
});

export const subcommandTyped = defineSubcommand({
    command: {
        name: "create",
        description: "Create a todo",
        options: [
            {
                name: "title",
                description: "Title",
                type: ApplicationCommandOptionType.String,
                required: true,
                autocomplete: true,
            },
        ],
    },
    autocomplete: ctx => {
        exactType<"title">()(ctx.focused.name);
        exactType<string | undefined>()(ctx.options.title);
    },
    run: ctx => {
        exactType<string>()(ctx.options.title);
    },
});

export const parentAndGroup = [
    defineParentCommand({
        command: { description: "Tools" },
    }),
    defineParentCommand({
        command: { name: "tools", description: "Tools" },
    }),
    defineSubcommandGroup({
        command: { description: "Diagnostics" },
    }),
    defineSubcommandGroup({
        command: { name: "diagnostics", description: "Diagnostics" },
    }),
    defineParentCommand({
        command: {
            description: "Bad",
            // @ts-expect-error Parent commands cannot declare options inline.
            options: [],
        },
    }),
    defineSubcommandGroup({
        command: {
            description: "Bad",
            // @ts-expect-error Subcommand groups cannot declare options inline.
            options: [],
        },
    }),
    defineSubcommand({
        command: {
            name: "bad",
            description: "Bad",
            // @ts-expect-error Subcommands omit type.
            type: ApplicationCommandOptionType.Subcommand,
        },
        run: () => {},
    }),
];

// ---------------------------------------------------------------------------
// Buttons: camelCase, raw API, and params templates omitting customId
// ---------------------------------------------------------------------------

const ticketParams = defineParams({
    id: "ticket.close",
    keys: ["ticketId"],
    schema: v.object({ ticketId: v.string() }),
});

export const buttonTemplates = [
    defineButton({
        template: {
            type: ComponentType.Button,
            customId: "profile.refresh",
            style: ButtonStyle.Primary,
            label: "Refresh",
        },
        run: () => {},
    }),
    defineButton({
        template: {
            type: ComponentType.Button,
            custom_id: "raw.refresh",
            style: ButtonStyle.Secondary,
            label: "Refresh",
        },
        run: () => {},
    }),
    defineButton({
        params: ticketParams,
        template: {
            type: ComponentType.Button,
            style: ButtonStyle.Danger,
            label: "Close",
        },
        run: () => {},
    }),
    defineButton({
        params: ticketParams,
        template: {
            type: ComponentType.Button,
            // @ts-expect-error Params templates omit customId.
            customId: "ticket.close",
            style: ButtonStyle.Danger,
            label: "Close",
        },
        run: () => {},
    }),
    defineButton({
        template: {
            type: ComponentType.Button,
            customId: "bad.link",
            // @ts-expect-error Button templates must be interactive, not link buttons.
            style: ButtonStyle.Link,
            url: "https://example.com",
        },
        run: () => {},
    }),
];

// ---------------------------------------------------------------------------
// Select menus: inferred componentType, typed ctx.values on camelCase string select
// ---------------------------------------------------------------------------

export const selectTemplates = [
    defineSelectMenu({
        template: {
            type: ComponentType.StringSelect,
            customId: "colour.choose",
            options: [
                { label: "Red", value: "red" },
                { label: "Blue", value: "blue" },
            ],
        },
        run: ctx => {
            exactType<readonly ("red" | "blue")[]>()(ctx.values);
        },
    }),
    defineSelectMenu({
        params: ticketParams,
        template: {
            type: ComponentType.StringSelect,
            options: [
                { label: "Low", value: "low" },
                { label: "High", value: "high" },
            ],
        },
        run: ctx => {
            exactType<readonly ("low" | "high")[]>()(ctx.values);
        },
    }),
    // Raw API template (such as JSX output) works without typed ctx.values.
    defineSelectMenu({
        template: {
            type: ComponentType.StringSelect,
            custom_id: "jsx.priority",
            options: [{ label: "Low", value: "low" }],
        },
        run: ctx => {
            // @ts-expect-error Raw API templates do not provide typed ctx.values.
            void ctx.values;
        },
    }),
    // Entity select template infers interaction type and omits ctx.values.
    defineSelectMenu({
        template: {
            type: ComponentType.UserSelect,
            customId: "user.choose",
        },
        run: ctx => {
            exactType<UserSelectMenuInteraction>()(ctx.interaction);
            // @ts-expect-error Entity selects do not provide ctx.values.
            void ctx.values;
        },
    }),
    defineSelectMenu({
        componentType: ComponentType.StringSelect,
        // @ts-expect-error Select menus with a template must omit componentType.
        template: {
            type: ComponentType.StringSelect,
            customId: "duplicate.kind",
            options: [{ label: "A", value: "a" }],
        },
        run: () => {},
    }),
    // @ts-expect-error Select menus without a template must declare componentType.
    defineSelectMenu({
        customId: "missing.kind",
        run: () => {},
    }),
];

// ---------------------------------------------------------------------------
// Modals: typed ctx.values for every modal control
// ---------------------------------------------------------------------------

export const modalTemplates = [
    defineModal({
        template: {
            customId: "ticket.full",
            title: "Full form",
            components: [
                {
                    type: ComponentType.TextDisplay,
                    content: "Fill out this form.",
                },
                {
                    type: ComponentType.Label,
                    label: "Title",
                    component: {
                        type: ComponentType.TextInput,
                        customId: "title",
                        style: TextInputStyle.Short,
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Priority",
                    component: {
                        type: ComponentType.StringSelect,
                        customId: "priority",
                        options: [
                            { label: "Low", value: "low" },
                            { label: "High", value: "high" },
                        ],
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Assignee",
                    component: {
                        type: ComponentType.UserSelect,
                        customId: "assignee",
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Files",
                    component: {
                        type: ComponentType.FileUpload,
                        customId: "files",
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Severity",
                    component: {
                        type: ComponentType.RadioGroup,
                        customId: "severity",
                        options: [
                            { label: "Minor", value: "minor" },
                            { label: "Major", value: "major" },
                        ],
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Optional radio",
                    component: {
                        type: ComponentType.RadioGroup,
                        customId: "optionalRadio",
                        required: false,
                        options: [
                            { label: "Yes", value: "yes" },
                            { label: "No", value: "no" },
                        ],
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Tags",
                    component: {
                        type: ComponentType.CheckboxGroup,
                        customId: "tags",
                        options: [
                            { label: "Bug", value: "bug" },
                            { label: "Docs", value: "docs" },
                        ],
                    },
                },
                {
                    type: ComponentType.Label,
                    label: "Urgent",
                    component: {
                        type: ComponentType.Checkbox,
                        customId: "urgent",
                    },
                },
            ],
        },
        run: ctx => {
            exactType<string>()(ctx.values.title);
            exactType<readonly ("low" | "high")[]>()(ctx.values.priority);
            exactType<readonly string[]>()(ctx.values.assignee);
            exactType<readonly Attachment[]>()(ctx.values.files);
            exactType<"minor" | "major">()(ctx.values.severity);
            exactType<"yes" | "no" | null>()(ctx.values.optionalRadio);
            exactType<readonly ("bug" | "docs")[]>()(ctx.values.tags);
            exactType<boolean>()(ctx.values.urgent);
            // @ts-expect-error Unknown control customId is rejected.
            void ctx.values.unknown;
        },
    }),
    // Params modal template omits customId and still types ctx.values.
    defineModal({
        params: ticketParams,
        template: {
            title: "Rename ticket",
            components: [
                {
                    type: ComponentType.Label,
                    label: "New title",
                    component: {
                        type: ComponentType.TextInput,
                        customId: "title",
                        style: TextInputStyle.Short,
                    },
                },
            ],
        },
        run: ctx => {
            exactType<string>()(ctx.values.title);
        },
    }),
    // Raw API modal template works without typed ctx.values.
    defineModal({
        template: {
            custom_id: "raw.modal",
            title: "Raw",
            components: [
                {
                    type: ComponentType.Label,
                    label: "Name",
                    component: {
                        type: ComponentType.TextInput,
                        custom_id: "name",
                        style: TextInputStyle.Short,
                    },
                },
            ],
        },
        run: ctx => {
            // @ts-expect-error Raw API templates do not provide typed ctx.values.
            void ctx.values;
        },
    }),
    // Params modal rejects explicit customId.
    defineModal({
        params: ticketParams,
        // @ts-expect-error Params modal templates omit customId.
        template: {
            customId: "ticket.close",
            title: "Bad",
            components: [],
        },
        run: () => {},
    }),
];

// ---------------------------------------------------------------------------
// Registry build() returns normalized API data; mixed rows work in ctx.reply()
// ---------------------------------------------------------------------------

export const checkBuildTypes = (
    buttons: ButtonRegistry,
    selectMenus: SelectMenuRegistry,
    modals: ModalRegistry,
) => {
    const builtButton: APIButtonComponentWithCustomId =
        buttons.build("profile.refresh");
    const builtSelect: APISelectMenuComponent =
        selectMenus.build("colour.choose");
    const builtModal: APIModalInteractionResponseCallbackData =
        modals.build("ticket.full");

    // Mixing a built API button with a camelCase button in one row compiles.
    const mixedReply: ReplyPayload = {
        content: "Mixed row",
        components: [
            {
                type: ComponentType.ActionRow,
                components: [
                    builtButton,
                    {
                        type: ComponentType.Button,
                        customId: "inline.secondary",
                        style: ButtonStyle.Secondary,
                        label: "Inline",
                    },
                ],
            },
        ],
    };

    void [builtSelect, builtModal, mixedReply];
};
