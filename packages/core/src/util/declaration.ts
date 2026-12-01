import {
    type APIApplicationCommand,
    type APIApplicationCommandOption,
    type APIButtonComponentWithCustomId,
    type APIChannelSelectComponent,
    type APIMessageComponentEmoji,
    type APIModalInteractionResponseCallbackData,
    type APISelectMenuComponent,
    type APISelectMenuOption,
    type APIStringSelectComponent,
    ApplicationCommandManager,
    ApplicationCommandOptionType,
    ApplicationCommandType,
    ApplicationIntegrationType,
    ButtonStyle,
    ChannelType,
    ComponentType,
    InteractionContextType,
    Locale,
    Options,
    parseEmoji,
    SelectMenuDefaultValueType,
    TextInputStyle,
} from "discord.js";

const jsonTransformer = Options.createDefault().jsonTransformer;

const toSnakeCase = (value: unknown) => {
    if (!jsonTransformer) {
        throw new Error("discord.js default jsonTransformer is unavailable.");
    }

    return jsonTransformer(value);
};

const chatInputNamePattern =
    /^[\p{Ll}\p{Lm}\p{Lo}\p{N}\p{sc=Devanagari}\p{sc=Thai}_-]+$/u;
const snowflakePattern = /^\d{1,20}$/;

const validLocales = new Set<string>(Object.values(Locale));
const validChannelTypes = new Set<number>(
    Object.values(ChannelType).filter(
        (value): value is number => typeof value === "number",
    ),
);
const validContexts = new Set<number>(
    Object.values(InteractionContextType).filter(
        (value): value is number => typeof value === "number",
    ),
);
const validIntegrationTypes = new Set<number>(
    Object.values(ApplicationIntegrationType).filter(
        (value): value is number => typeof value === "number",
    ),
);
const validInteractiveStyles = new Set<number>([
    ButtonStyle.Primary,
    ButtonStyle.Secondary,
    ButtonStyle.Success,
    ButtonStyle.Danger,
]);

/** Rejects non-objects, arrays, class instances, and builder / JSONEncodable instances. */
export const assertPlainDeclaration: (
    value: unknown,
    label: string,
) => asserts value is Record<string, unknown> = (value, label) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new TypeError(`${label} must be a plain data object.`);
    }

    if ("toJSON" in value && typeof value.toJSON === "function") {
        throw new TypeError(
            `${label} must be plain discord.js data, not a builder instance.`,
        );
    }

    const prototype = Object.getPrototypeOf(value);

    if (prototype !== Object.prototype && prototype !== null) {
        throw new TypeError(`${label} must be a plain data object.`);
    }
};

/** Recursively strips keys whose values are `undefined`. */
export const stripUndefined = <Value>(value: Value): Value => {
    if (Array.isArray(value)) {
        return value.map(item => stripUndefined(item)) as Value;
    }

    if (!value || typeof value !== "object") {
        return value;
    }

    const result: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(value)) {
        if (entry === undefined) continue;

        result[key] = stripUndefined(entry);
    }

    return result as Value;
};

/** Transform a discord.js command declaration to a Discord API command payload. */
export const serializeCommandData = (
    data: Record<string, unknown>,
): Record<string, unknown> => {
    const transformCommand = (
        ApplicationCommandManager as unknown as {
            transformCommand: (command: unknown) => unknown;
        }
    ).transformCommand;
    const transformed = stripUndefined(transformCommand(data)) as Record<
        string,
        unknown
    >;

    if (transformed.type === undefined) {
        transformed.type = ApplicationCommandType.ChatInput;
    }

    return transformed;
};

const normalizeEmojiValue = (value: unknown): unknown => {
    if (typeof value !== "string") {
        return value;
    }

    const parsed = parseEmoji(value);

    if (!parsed) {
        return value;
    }

    return stripUndefined({
        id: parsed.id,
        name: parsed.name,
        animated: parsed.animated,
    });
};

const normalizeEmojis = (value: unknown): unknown => {
    if (Array.isArray(value)) {
        return value.map(item => normalizeEmojis(item));
    }

    if (!value || typeof value !== "object") {
        return value;
    }

    const record = value as Record<string, unknown>;
    const result: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(record)) {
        result[key] =
            key === "emoji"
                ? normalizeEmojiValue(entry)
                : normalizeEmojis(entry);
    }

    return result;
};

/**
 * Convert a camelCase discord.js or snake_case Discord API template into a fresh
 * Discord API (snake_case) copy, optionally setting its top-level `custom_id`.
 */
export const normalizeComponentTemplate = <Result>(
    template: Record<string, unknown>,
    customId?: string,
): Result => {
    const cloned = structuredClone(template);
    const transformed = toSnakeCase(cloned) as Record<string, unknown>;
    const normalized = stripUndefined(normalizeEmojis(transformed)) as Record<
        string,
        unknown
    >;

    if (customId !== undefined) {
        normalized.custom_id = customId;
    }

    return normalized as Result;
};

const assertString = (
    value: unknown,
    name: string,
    min: number,
    max: number,
) => {
    if (typeof value !== "string") {
        throw new TypeError(`${name} must be a string.`);
    }

    if (value.length < min || value.length > max) {
        throw new RangeError(
            `${name} length must be between ${min} and ${max}.`,
        );
    }
};

const assertBoolean = (value: unknown, name: string) => {
    if (typeof value !== "boolean") {
        throw new TypeError(`${name} must be a boolean.`);
    }
};

const assertInteger = (
    value: unknown,
    name: string,
    min: number,
    max: number,
) => {
    if (typeof value !== "number" || !Number.isInteger(value)) {
        throw new TypeError(`${name} must be an integer.`);
    }

    if (value < min || value > max) {
        throw new RangeError(`${name} must be between ${min} and ${max}.`);
    }
};

const assertFiniteNumber = (value: unknown, name: string) => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`${name} must be a finite number.`);
    }
};

const assertSnowflake = (value: unknown, name: string) => {
    if (typeof value !== "string" || !snowflakePattern.test(value)) {
        throw new RangeError(`${name} must be a valid snowflake ID.`);
    }
};

const validateLocalizations = (
    value: unknown,
    field: string,
    min: number,
    max: number,
    chatInputName = false,
) => {
    if (value === undefined || value === null) return;

    if (typeof value !== "object" || Array.isArray(value)) {
        throw new TypeError(`${field} must be a localization map.`);
    }

    for (const [locale, localized] of Object.entries(value)) {
        if (!validLocales.has(locale)) {
            throw new RangeError(`Invalid locale "${locale}" in ${field}.`);
        }

        if (localized === null || localized === undefined) continue;

        assertString(localized, `${field}.${locale}`, min, max);

        if (chatInputName && !chatInputNamePattern.test(localized as string)) {
            throw new RangeError(
                `Localized name in ${field}.${locale} must match Discord's command name rules.`,
            );
        }
    }
};

const validateChatInputName = (value: unknown, label: string) => {
    assertString(value, label, 1, 32);

    if (!chatInputNamePattern.test(value as string)) {
        throw new RangeError(
            `${label} "${value}" must be lowercase and match Discord's command name pattern.`,
        );
    }
};

const validateChoices = (
    choices: unknown,
    numeric: boolean,
    optionName: string,
) => {
    if (choices === undefined) return;

    if (!Array.isArray(choices) || choices.length > 25) {
        throw new RangeError(
            `Option "${optionName}" allows at most 25 choices.`,
        );
    }

    for (const choice of choices) {
        if (!choice || typeof choice !== "object") {
            throw new TypeError(
                `Choices on option "${optionName}" must be objects.`,
            );
        }

        const record = choice as Record<string, unknown>;
        assertString(record.name, `Choice name on "${optionName}"`, 1, 100);
        validateLocalizations(
            record.name_localizations,
            `choice name_localizations on "${optionName}"`,
            1,
            100,
        );

        if (numeric) {
            assertFiniteNumber(record.value, `Choice value on "${optionName}"`);
        } else {
            assertString(
                record.value,
                `Choice value on "${optionName}"`,
                1,
                100,
            );
        }
    }
};

const validateLeafOption = (option: Record<string, unknown>) => {
    validateChatInputName(option.name, "Option name");
    assertString(
        option.description,
        `Option "${option.name}" description`,
        1,
        100,
    );
    validateLocalizations(
        option.name_localizations,
        `Option "${option.name}" name_localizations`,
        1,
        32,
        true,
    );
    validateLocalizations(
        option.description_localizations,
        `Option "${option.name}" description_localizations`,
        1,
        100,
    );

    if (option.required !== undefined) {
        assertBoolean(option.required, `Option "${option.name}" required`);
    }

    if (option.autocomplete !== undefined) {
        assertBoolean(
            option.autocomplete,
            `Option "${option.name}" autocomplete`,
        );
    }

    const name = option.name as string;

    switch (option.type) {
        case ApplicationCommandOptionType.String:
            if (option.autocomplete && option.choices !== undefined) {
                throw new RangeError(
                    `Option "${name}" cannot set both autocomplete and choices.`,
                );
            }

            validateChoices(option.choices, false, name);

            if (option.min_length !== undefined) {
                assertInteger(
                    option.min_length,
                    `Option "${name}" min_length`,
                    0,
                    6_000,
                );
            }

            if (option.max_length !== undefined) {
                assertInteger(
                    option.max_length,
                    `Option "${name}" max_length`,
                    1,
                    6_000,
                );
            }

            if (
                typeof option.min_length === "number" &&
                typeof option.max_length === "number" &&
                option.min_length > option.max_length
            ) {
                throw new RangeError(
                    `Option "${name}" min_length must not exceed max_length.`,
                );
            }

            break;

        case ApplicationCommandOptionType.Integer:
        case ApplicationCommandOptionType.Number:
            if (option.autocomplete && option.choices !== undefined) {
                throw new RangeError(
                    `Option "${name}" cannot set both autocomplete and choices.`,
                );
            }

            validateChoices(option.choices, true, name);

            if (option.min_value !== undefined) {
                if (option.type === ApplicationCommandOptionType.Integer) {
                    assertInteger(
                        option.min_value,
                        `Option "${name}" min_value`,
                        Number.MIN_SAFE_INTEGER,
                        Number.MAX_SAFE_INTEGER,
                    );
                } else {
                    assertFiniteNumber(
                        option.min_value,
                        `Option "${name}" min_value`,
                    );
                }
            }

            if (option.max_value !== undefined) {
                if (option.type === ApplicationCommandOptionType.Integer) {
                    assertInteger(
                        option.max_value,
                        `Option "${name}" max_value`,
                        Number.MIN_SAFE_INTEGER,
                        Number.MAX_SAFE_INTEGER,
                    );
                } else {
                    assertFiniteNumber(
                        option.max_value,
                        `Option "${name}" max_value`,
                    );
                }
            }

            if (
                typeof option.min_value === "number" &&
                typeof option.max_value === "number" &&
                option.min_value > option.max_value
            ) {
                throw new RangeError(
                    `Option "${name}" min_value must not exceed max_value.`,
                );
            }

            break;

        case ApplicationCommandOptionType.Channel:
            if (option.channel_types !== undefined) {
                if (
                    !Array.isArray(option.channel_types) ||
                    !option.channel_types.every(
                        item =>
                            typeof item === "number" &&
                            validChannelTypes.has(item),
                    )
                ) {
                    throw new RangeError(
                        `Option "${name}" contains an invalid channel type.`,
                    );
                }
            }

            break;

        case ApplicationCommandOptionType.Attachment:
            if (option.file_types !== undefined) {
                if (
                    !Array.isArray(option.file_types) ||
                    option.file_types.length < 1 ||
                    option.file_types.length > 10 ||
                    !option.file_types.every(
                        item => typeof item === "string" && item.length > 0,
                    )
                ) {
                    throw new RangeError(
                        `Option "${name}" file_types must contain between 1 and 10 strings.`,
                    );
                }
            }

            break;

        case ApplicationCommandOptionType.Boolean:
        case ApplicationCommandOptionType.User:
        case ApplicationCommandOptionType.Role:
        case ApplicationCommandOptionType.Mentionable:
            break;

        default:
            throw new TypeError(`Option "${name}" has an invalid option type.`);
    }
};

const validateLeafOptions = (options: unknown) => {
    if (options === undefined) return;

    if (!Array.isArray(options) || options.length > 25) {
        throw new RangeError("Commands allow at most 25 options.");
    }

    const seen = new Set<string>();
    let sawOptional = false;

    for (const raw of options) {
        if (!raw || typeof raw !== "object") {
            throw new TypeError("Command options must be objects.");
        }

        const option = raw as Record<string, unknown>;

        if (
            option.type === ApplicationCommandOptionType.Subcommand ||
            option.type === ApplicationCommandOptionType.SubcommandGroup
        ) {
            throw new TypeError(
                "Leaf command options cannot contain subcommands or subcommand groups.",
            );
        }

        validateLeafOption(option);

        const name = option.name as string;

        if (seen.has(name)) {
            throw new RangeError(`Duplicate option name "${name}".`);
        }

        seen.add(name);

        if (option.required === true) {
            if (sawOptional) {
                throw new RangeError(
                    `Required option "${name}" must appear before optional options.`,
                );
            }
        } else {
            sawOptional = true;
        }
    }
};

const validateSubcommandOption = (option: Record<string, unknown>) => {
    validateChatInputName(option.name, "Subcommand name");
    assertString(
        option.description,
        `Subcommand "${option.name}" description`,
        1,
        100,
    );
    validateLocalizations(
        option.name_localizations,
        `Subcommand "${option.name}" name_localizations`,
        1,
        32,
        true,
    );
    validateLocalizations(
        option.description_localizations,
        `Subcommand "${option.name}" description_localizations`,
        1,
        100,
    );
    validateLeafOptions(option.options);
};

const validateSubcommandGroupOption = (option: Record<string, unknown>) => {
    validateChatInputName(option.name, "Subcommand group name");
    assertString(
        option.description,
        `Subcommand group "${option.name}" description`,
        1,
        100,
    );
    validateLocalizations(
        option.name_localizations,
        `Subcommand group "${option.name}" name_localizations`,
        1,
        32,
        true,
    );
    validateLocalizations(
        option.description_localizations,
        `Subcommand group "${option.name}" description_localizations`,
        1,
        100,
    );

    if (
        !Array.isArray(option.options) ||
        option.options.length < 1 ||
        option.options.length > 25
    ) {
        throw new RangeError(
            `Subcommand group "${option.name}" must contain between 1 and 25 subcommands.`,
        );
    }

    const seen = new Set<string>();

    for (const child of option.options) {
        if (
            !child ||
            typeof child !== "object" ||
            (child as APIApplicationCommandOption).type !==
                ApplicationCommandOptionType.Subcommand
        ) {
            throw new TypeError(
                `Subcommand group "${option.name}" may only contain subcommands.`,
            );
        }

        validateSubcommandOption(child as Record<string, unknown>);
        const childName = (child as Record<string, unknown>).name as string;

        if (seen.has(childName)) {
            throw new RangeError(
                `Duplicate subcommand "${childName}" in group "${option.name}".`,
            );
        }

        seen.add(childName);
    }
};

/** Validates a serialized Discord application command payload. */
export const validateCommandPayload = (payload: Record<string, unknown>) => {
    const type =
        (payload.type as ApplicationCommandType | undefined) ??
        ApplicationCommandType.ChatInput;

    if (
        type !== ApplicationCommandType.ChatInput &&
        type !== ApplicationCommandType.User &&
        type !== ApplicationCommandType.Message
    ) {
        throw new TypeError(
            "Commands must be chat-input, user, or message application commands.",
        );
    }

    if (payload.nsfw !== undefined) {
        assertBoolean(payload.nsfw, "Command nsfw");
    }

    if (payload.contexts !== undefined) {
        if (
            !Array.isArray(payload.contexts) ||
            !payload.contexts.every(
                item => typeof item === "number" && validContexts.has(item),
            )
        ) {
            throw new RangeError("Command contains an invalid context.");
        }
    }

    if (payload.integration_types !== undefined) {
        if (
            !Array.isArray(payload.integration_types) ||
            !payload.integration_types.every(
                item =>
                    typeof item === "number" && validIntegrationTypes.has(item),
            )
        ) {
            throw new RangeError(
                "Command contains an invalid integration type.",
            );
        }
    }

    if (
        payload.default_member_permissions !== undefined &&
        payload.default_member_permissions !== null &&
        typeof payload.default_member_permissions !== "string"
    ) {
        throw new TypeError(
            "Command default_member_permissions must be a permission bitfield string or null.",
        );
    }

    if (type !== ApplicationCommandType.ChatInput) {
        assertString(payload.name, "Command name", 1, 32);
        validateLocalizations(
            payload.name_localizations,
            "Command name_localizations",
            1,
            32,
        );

        if (payload.description !== undefined && payload.description !== "") {
            throw new TypeError(
                "Context-menu commands cannot define a description.",
            );
        }

        if (Array.isArray(payload.options) && payload.options.length > 0) {
            throw new TypeError("Context-menu commands cannot define options.");
        }

        return;
    }

    validateChatInputName(payload.name, "Command name");
    assertString(payload.description, "Command description", 1, 100);
    validateLocalizations(
        payload.name_localizations,
        "Command name_localizations",
        1,
        32,
        true,
    );
    validateLocalizations(
        payload.description_localizations,
        "Command description_localizations",
        1,
        100,
    );

    const options = (payload as Partial<APIApplicationCommand>).options;

    if (options === undefined) return;

    if (!Array.isArray(options) || options.length > 25) {
        throw new RangeError("Commands allow at most 25 options.");
    }

    const hasSubcommands = options.some(
        option =>
            option &&
            typeof option === "object" &&
            (option.type === ApplicationCommandOptionType.Subcommand ||
                option.type === ApplicationCommandOptionType.SubcommandGroup),
    );

    if (!hasSubcommands) {
        validateLeafOptions(options);

        return;
    }

    const seen = new Set<string>();

    for (const option of options) {
        if (!option || typeof option !== "object") {
            throw new TypeError("Command options must be objects.");
        }

        const record = option as unknown as Record<string, unknown>;

        if (option.type === ApplicationCommandOptionType.Subcommand) {
            validateSubcommandOption(record);
        } else if (
            option.type === ApplicationCommandOptionType.SubcommandGroup
        ) {
            validateSubcommandGroupOption(record);
        } else {
            throw new TypeError(
                "Commands cannot mix subcommands or groups with regular options.",
            );
        }

        const childName = record.name as string;

        if (seen.has(childName)) {
            throw new RangeError(`Duplicate child option "${childName}".`);
        }

        seen.add(childName);
    }
};

const validateEmoji = (emoji: unknown) => {
    if (!emoji || typeof emoji !== "object" || Array.isArray(emoji)) {
        throw new TypeError("Emoji must be an object.");
    }

    const { id, name, animated } = emoji as APIMessageComponentEmoji;

    if (id === undefined && name === undefined) {
        throw new RangeError("Emoji must specify either a name or an id.");
    }

    if (id !== undefined) {
        assertSnowflake(id, "Emoji id");
    }

    if (name !== undefined) {
        assertString(name, "Emoji name", 1, 64);
    }

    if (animated !== undefined) {
        assertBoolean(animated, "Emoji animated");
    }
};

/** Validates a normalized Discord API interactive button template. */
export const validateButtonTemplate = (data: Record<string, unknown>) => {
    if (data.type !== ComponentType.Button) {
        throw new TypeError(
            "Button templates must have type ComponentType.Button.",
        );
    }

    if (
        typeof data.style !== "number" ||
        !validInteractiveStyles.has(data.style)
    ) {
        throw new TypeError(
            "Button templates must use an interactive button style (Primary, Secondary, Success, or Danger).",
        );
    }

    if ("url" in data || "sku_id" in data) {
        throw new TypeError(
            "Button templates must be interactive custom-ID buttons, not link or premium buttons.",
        );
    }

    const button = data as unknown as APIButtonComponentWithCustomId;
    assertString(button.custom_id, "Button custom_id", 1, 100);

    if (button.disabled !== undefined) {
        assertBoolean(button.disabled, "Button disabled");
    }

    if (button.label === undefined && button.emoji === undefined) {
        throw new RangeError(
            "Button templates must specify a label or an emoji.",
        );
    }

    if (button.label !== undefined) {
        assertString(button.label, "Button label", 1, 80);
    }

    if (button.emoji !== undefined) {
        validateEmoji(button.emoji);
    }
};

const validateSelectOption = (option: unknown) => {
    if (!option || typeof option !== "object") {
        throw new TypeError("Select options must be objects.");
    }

    const item = option as APISelectMenuOption;
    assertString(item.label, "Option label", 1, 100);
    assertString(item.value, "Option value", 1, 100);

    if (item.description !== undefined) {
        assertString(item.description, "Option description", 1, 100);
    }

    if (item.emoji !== undefined) {
        validateEmoji(item.emoji);
    }

    if (item.default !== undefined) {
        assertBoolean(item.default, "Option default");
    }
};

const allowedDefaultValueTypes: Partial<
    Record<ComponentType, readonly SelectMenuDefaultValueType[]>
> = {
    [ComponentType.UserSelect]: [SelectMenuDefaultValueType.User],
    [ComponentType.RoleSelect]: [SelectMenuDefaultValueType.Role],
    [ComponentType.MentionableSelect]: [
        SelectMenuDefaultValueType.User,
        SelectMenuDefaultValueType.Role,
    ],
    [ComponentType.ChannelSelect]: [SelectMenuDefaultValueType.Channel],
};

/** Validates a normalized Discord API select-menu template. */
export const validateSelectTemplate = (
    data: Record<string, unknown>,
    expectedType?: ComponentType,
    inModal = false,
) => {
    const select = data as unknown as APISelectMenuComponent;

    if (
        select.type !== ComponentType.StringSelect &&
        select.type !== ComponentType.UserSelect &&
        select.type !== ComponentType.RoleSelect &&
        select.type !== ComponentType.MentionableSelect &&
        select.type !== ComponentType.ChannelSelect
    ) {
        throw new TypeError(
            "Select menu templates must be string, user, role, mentionable, or channel select data.",
        );
    }

    if (expectedType !== undefined && select.type !== expectedType) {
        throw new Error(
            "Select menu template type must match its handler's component type.",
        );
    }

    assertString(select.custom_id, "Select custom_id", 1, 100);

    if (select.placeholder !== undefined) {
        assertString(select.placeholder, "Select placeholder", 0, 150);
    }

    if (select.min_values !== undefined) {
        assertInteger(select.min_values, "Select min_values", 0, 25);
    }

    if (select.max_values !== undefined) {
        assertInteger(select.max_values, "Select max_values", 1, 25);
    }

    if (
        select.min_values !== undefined &&
        select.max_values !== undefined &&
        select.min_values > select.max_values
    ) {
        throw new RangeError("Select min_values must not exceed max_values.");
    }

    if (select.disabled !== undefined) {
        if (inModal) {
            throw new RangeError(
                "Modals cannot contain disabled select menus.",
            );
        }

        assertBoolean(select.disabled, "Select disabled");
    }

    if (select.required !== undefined) {
        assertBoolean(select.required, "Select required");
    }

    if (select.type === ComponentType.StringSelect) {
        const stringSelect = select as APIStringSelectComponent;

        if (
            !Array.isArray(stringSelect.options) ||
            stringSelect.options.length < 1 ||
            stringSelect.options.length > 25
        ) {
            throw new RangeError(
                "String select templates require between 1 and 25 options.",
            );
        }

        if (
            stringSelect.min_values !== undefined &&
            stringSelect.min_values > stringSelect.options.length
        ) {
            throw new RangeError(
                "Select min_values must not exceed the number of options.",
            );
        }

        const values = new Set<string>();

        for (const option of stringSelect.options) {
            validateSelectOption(option);

            if (values.has(option.value)) {
                throw new RangeError(
                    `Duplicate select option value "${option.value}".`,
                );
            }

            values.add(option.value);
        }

        return;
    }

    if ("default_values" in select && select.default_values !== undefined) {
        if (
            !Array.isArray(select.default_values) ||
            select.default_values.length > 25
        ) {
            throw new RangeError(
                "Select menus allow at most 25 default values.",
            );
        }

        if (
            select.max_values !== undefined &&
            select.default_values.length > select.max_values
        ) {
            throw new RangeError(
                "Select default_values must not exceed max_values.",
            );
        }

        const allowedTypes = allowedDefaultValueTypes[select.type] ?? [];

        for (const entry of select.default_values) {
            if (!entry || typeof entry !== "object") {
                throw new TypeError("Select default values must be objects.");
            }

            assertSnowflake(entry.id, "Select default value id");

            if (!allowedTypes.includes(entry.type)) {
                throw new TypeError(
                    `Invalid default value type "${entry.type}" for this select menu.`,
                );
            }
        }
    }

    if (select.type === ComponentType.ChannelSelect) {
        const channelSelect = select as APIChannelSelectComponent;

        if (channelSelect.channel_types !== undefined) {
            if (
                !Array.isArray(channelSelect.channel_types) ||
                !channelSelect.channel_types.every(
                    item =>
                        typeof item === "number" && validChannelTypes.has(item),
                )
            ) {
                throw new RangeError(
                    "Select contains an invalid channel type.",
                );
            }
        }
    }
};

const validateModalControl = (
    control: Record<string, unknown>,
    ids: Set<string>,
) => {
    assertString(control.custom_id, "Modal control custom_id", 1, 100);
    const id = control.custom_id as string;

    if (ids.has(id)) {
        throw new RangeError(
            `Modal template contains duplicate control custom ID "${id}".`,
        );
    }

    ids.add(id);

    switch (control.type) {
        case ComponentType.TextInput:
            if (
                control.style !== TextInputStyle.Short &&
                control.style !== TextInputStyle.Paragraph
            ) {
                throw new RangeError(
                    "Text input style must be Short or Paragraph.",
                );
            }

            if (control.required !== undefined) {
                assertBoolean(control.required, "Text input required");
            }

            if (control.placeholder !== undefined) {
                assertString(
                    control.placeholder,
                    "Text input placeholder",
                    0,
                    100,
                );
            }

            if (control.value !== undefined) {
                assertString(control.value, "Text input value", 0, 4_000);
            }

            if (control.min_length !== undefined) {
                assertInteger(
                    control.min_length,
                    "Text input min_length",
                    0,
                    4_000,
                );
            }

            if (control.max_length !== undefined) {
                assertInteger(
                    control.max_length,
                    "Text input max_length",
                    1,
                    4_000,
                );
            }

            if (
                typeof control.min_length === "number" &&
                typeof control.max_length === "number" &&
                control.min_length > control.max_length
            ) {
                throw new RangeError(
                    "Text input min_length must not exceed max_length.",
                );
            }

            break;

        case ComponentType.StringSelect:
        case ComponentType.UserSelect:
        case ComponentType.RoleSelect:
        case ComponentType.MentionableSelect:
        case ComponentType.ChannelSelect:
            validateSelectTemplate(control, undefined, true);
            break;

        case ComponentType.FileUpload:
            if (control.required !== undefined) {
                assertBoolean(control.required, "File upload required");
            }

            if (control.min_values !== undefined) {
                assertInteger(
                    control.min_values,
                    "File upload min_values",
                    0,
                    10,
                );
            }

            if (control.max_values !== undefined) {
                assertInteger(
                    control.max_values,
                    "File upload max_values",
                    1,
                    10,
                );
            }

            if (
                typeof control.min_values === "number" &&
                typeof control.max_values === "number" &&
                control.min_values > control.max_values
            ) {
                throw new RangeError(
                    "File upload min_values must not exceed max_values.",
                );
            }

            if (control.file_types !== undefined) {
                if (
                    !Array.isArray(control.file_types) ||
                    control.file_types.length < 1 ||
                    control.file_types.length > 10 ||
                    !control.file_types.every(
                        item => typeof item === "string" && item.length > 0,
                    )
                ) {
                    throw new RangeError(
                        "File upload file_types must contain between 1 and 10 strings.",
                    );
                }
            }

            break;

        case ComponentType.RadioGroup: {
            if (control.required !== undefined) {
                assertBoolean(control.required, "Radio group required");
            }

            if (
                !Array.isArray(control.options) ||
                control.options.length < 2 ||
                control.options.length > 10
            ) {
                throw new RangeError(
                    "Radio groups require between 2 and 10 options.",
                );
            }

            const values = new Set<string>();
            let defaults = 0;

            for (const raw of control.options) {
                if (!raw || typeof raw !== "object") {
                    throw new TypeError("Radio group options must be objects.");
                }

                const opt = raw as Record<string, unknown>;
                assertString(opt.label, "Radio option label", 1, 100);
                assertString(opt.value, "Radio option value", 1, 100);

                if (opt.description !== undefined) {
                    assertString(
                        opt.description,
                        "Radio option description",
                        1,
                        100,
                    );
                }

                if (opt.default !== undefined) {
                    assertBoolean(opt.default, "Radio option default");

                    if (opt.default) {
                        defaults++;
                    }
                }

                if (values.has(opt.value as string)) {
                    throw new RangeError(
                        `Duplicate radio option value "${opt.value}".`,
                    );
                }

                values.add(opt.value as string);
            }

            if (defaults > 1) {
                throw new RangeError(
                    "Radio groups allow at most one default option.",
                );
            }

            break;
        }

        case ComponentType.CheckboxGroup: {
            if (control.required !== undefined) {
                assertBoolean(control.required, "Checkbox group required");
            }

            if (
                !Array.isArray(control.options) ||
                control.options.length < 1 ||
                control.options.length > 10
            ) {
                throw new RangeError(
                    "Checkbox groups require between 1 and 10 options.",
                );
            }

            if (control.min_values !== undefined) {
                assertInteger(
                    control.min_values,
                    "Checkbox group min_values",
                    0,
                    10,
                );
            }

            if (control.max_values !== undefined) {
                assertInteger(
                    control.max_values,
                    "Checkbox group max_values",
                    1,
                    10,
                );
            }

            if (
                typeof control.min_values === "number" &&
                typeof control.max_values === "number" &&
                control.min_values > control.max_values
            ) {
                throw new RangeError(
                    "Checkbox group min_values must not exceed max_values.",
                );
            }

            if (
                typeof control.min_values === "number" &&
                control.min_values > control.options.length
            ) {
                throw new RangeError(
                    "Checkbox group min_values must not exceed the number of options.",
                );
            }

            const values = new Set<string>();

            for (const raw of control.options) {
                if (!raw || typeof raw !== "object") {
                    throw new TypeError(
                        "Checkbox group options must be objects.",
                    );
                }

                const opt = raw as Record<string, unknown>;
                assertString(opt.label, "Checkbox option label", 1, 100);
                assertString(opt.value, "Checkbox option value", 1, 100);

                if (opt.description !== undefined) {
                    assertString(
                        opt.description,
                        "Checkbox option description",
                        1,
                        100,
                    );
                }

                if (opt.default !== undefined) {
                    assertBoolean(opt.default, "Checkbox option default");
                }

                if (values.has(opt.value as string)) {
                    throw new RangeError(
                        `Duplicate checkbox option value "${opt.value}".`,
                    );
                }

                values.add(opt.value as string);
            }

            break;
        }

        case ComponentType.Checkbox:
            if (control.default !== undefined) {
                assertBoolean(control.default, "Checkbox default");
            }

            break;

        default:
            throw new TypeError("Unsupported modal control.");
    }
};

/** Validates a normalized Discord API modal template. */
export const validateModalTemplate = (data: Record<string, unknown>) => {
    const modal = data as unknown as APIModalInteractionResponseCallbackData;

    assertString(modal.custom_id, "Modal custom_id", 1, 100);
    assertString(modal.title, "Modal title", 1, 45);

    if (
        !Array.isArray(modal.components) ||
        modal.components.length < 1 ||
        modal.components.length > 5
    ) {
        throw new RangeError(
            "Modal templates require between 1 and 5 components.",
        );
    }

    const controlIds = new Set<string>();

    for (const raw of modal.components) {
        if (!raw || typeof raw !== "object") {
            throw new TypeError("Modal components must be objects.");
        }

        const entry = raw as unknown as Record<string, unknown>;

        if (entry.type === ComponentType.TextDisplay) {
            assertString(entry.content, "Text display content", 1, 4_000);
            continue;
        }

        if (entry.type !== ComponentType.Label) {
            throw new TypeError(
                "Modal template components must be Label or TextDisplay objects.",
            );
        }

        assertString(entry.label, "Modal label", 1, 45);

        if (entry.description !== undefined) {
            assertString(entry.description, "Modal label description", 1, 100);
        }

        if (!entry.component || typeof entry.component !== "object") {
            throw new TypeError("Modal labels require a control component.");
        }

        validateModalControl(
            entry.component as Record<string, unknown>,
            controlIds,
        );
    }
};
