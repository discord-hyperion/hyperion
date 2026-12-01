import {
    type APIActionRowComponent,
    type APIButtonComponent,
    type APIChannelSelectComponent,
    type APICheckboxComponent,
    type APICheckboxGroupComponent,
    type APIComponentInMessageActionRow,
    type APIContainerComponent,
    type APIEmbed,
    type APIFileUploadComponent,
    type APIMediaGalleryComponent,
    type APIMessageComponentEmoji,
    type APIMessageTopLevelComponent,
    type APIModalInteractionResponseCallbackData,
    type APIRadioGroupComponent,
    type APISectionComponent,
    type APISelectMenuComponent,
    type APISelectMenuOption,
    type APISeparatorComponent,
    type APIStringSelectComponent,
    type APITextDisplayComponent,
    type APITextInputComponent,
    type APIThumbnailComponent,
    ButtonStyle,
    ChannelType,
    ComponentType,
    SeparatorSpacingSize,
    TextInputStyle,
} from "discord-api-types/v10";

const snowflakePattern = /^\d{1,20}$/;

const validChannelTypes = new Set<number>(
    Object.values(ChannelType).filter(
        (value): value is number => typeof value === "number",
    ),
);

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

const assertUrl = (
    value: unknown,
    name: string,
    protocols: readonly string[],
    maxLength?: number,
) => {
    if (typeof value !== "string") {
        throw new TypeError(`${name} must be a string URL.`);
    }

    if (maxLength !== undefined && value.length > maxLength) {
        throw new RangeError(
            `${name} must not exceed ${maxLength} characters.`,
        );
    }

    let parsed: URL;

    try {
        parsed = new URL(value);
    } catch {
        throw new RangeError(`${name} must be a valid URL.`);
    }

    if (!protocols.includes(parsed.protocol)) {
        throw new RangeError(
            `${name} must use one of: ${protocols.join(", ")}.`,
        );
    }
};

const assertSnowflake = (value: unknown, name: string) => {
    if (typeof value !== "string" || !snowflakePattern.test(value)) {
        throw new RangeError(`${name} must be a valid snowflake ID.`);
    }
};

export const validateEmoji = (emoji: unknown) => {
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

export const validateEmbed = (embed: APIEmbed) => {
    let total = 0;

    if (embed.color !== undefined) {
        assertInteger(embed.color, "Embed color", 0, 0xffffff);
    }

    if (embed.url !== undefined) {
        assertUrl(embed.url, "Embed url", ["http:", "https:"]);
    }

    if (embed.timestamp !== undefined) {
        if (
            typeof embed.timestamp !== "string" ||
            Number.isNaN(Date.parse(embed.timestamp))
        ) {
            throw new RangeError("Embed timestamp must be a valid timestamp.");
        }
    }

    if (embed.title !== undefined) {
        assertString(embed.title, "Embed title", 1, 256);
        total += embed.title.length;
    }

    if (embed.description !== undefined) {
        assertString(embed.description, "Embed description", 1, 4_096);
        total += embed.description.length;
    }

    if (embed.author !== undefined) {
        assertString(embed.author.name, "Embed author name", 1, 256);
        total += embed.author.name.length;

        if (embed.author.url !== undefined) {
            assertUrl(embed.author.url, "Embed author url", [
                "http:",
                "https:",
            ]);
        }

        if (embed.author.icon_url !== undefined) {
            assertUrl(embed.author.icon_url, "Embed author icon_url", [
                "http:",
                "https:",
                "attachment:",
            ]);
        }
    }

    if (embed.footer !== undefined) {
        assertString(embed.footer.text, "Embed footer text", 1, 2_048);
        total += embed.footer.text.length;

        if (embed.footer.icon_url !== undefined) {
            assertUrl(embed.footer.icon_url, "Embed footer icon_url", [
                "http:",
                "https:",
                "attachment:",
            ]);
        }
    }

    if (embed.image !== undefined) {
        assertUrl(embed.image.url, "Embed image url", [
            "http:",
            "https:",
            "attachment:",
        ]);
    }

    if (embed.thumbnail !== undefined) {
        assertUrl(embed.thumbnail.url, "Embed thumbnail url", [
            "http:",
            "https:",
            "attachment:",
        ]);
    }

    if (embed.fields !== undefined) {
        if (embed.fields.length > 25) {
            throw new RangeError("Embeds allow at most 25 fields.");
        }

        for (const field of embed.fields) {
            assertString(field.name, "Embed field name", 1, 256);
            assertString(field.value, "Embed field value", 1, 1_024);

            if (field.inline !== undefined) {
                assertBoolean(field.inline, "Embed field inline");
            }

            total += field.name.length + field.value.length;
        }
    }

    if (total > 6_000) {
        throw new RangeError(
            "Combined embed text must not exceed 6000 characters.",
        );
    }
};

export const validateButton = (
    button: APIButtonComponent | Omit<APIButtonComponent, "custom_id">,
    requireCustomId: boolean,
) => {
    if (button.disabled !== undefined) {
        assertBoolean(button.disabled, "Button disabled");
    }

    if (button.style === ButtonStyle.Link) {
        if (!("url" in button)) {
            throw new TypeError("Link buttons require a url.");
        }

        assertUrl(
            button.url,
            "Button url",
            ["http:", "https:", "discord:"],
            512,
        );
    } else if (button.style === ButtonStyle.Premium) {
        if (!("sku_id" in button)) {
            throw new TypeError("Premium buttons require a sku_id.");
        }

        assertSnowflake(button.sku_id, "Button sku_id");

        return;
    } else {
        const customId = "custom_id" in button ? button.custom_id : undefined;

        if (requireCustomId || customId !== undefined) {
            assertString(customId, "Button custom_id", 1, 100);
        }
    }

    const label = "label" in button ? button.label : undefined;
    const emoji = "emoji" in button ? button.emoji : undefined;

    if (label === undefined && emoji === undefined) {
        throw new RangeError("Buttons must specify a label or an emoji.");
    }

    if (label !== undefined) {
        assertString(label, "Button label", 1, 80);
    }

    if (emoji !== undefined) {
        validateEmoji(emoji);
    }
};

const validateSelectOption = (option: APISelectMenuOption) => {
    assertString(option.label, "Option label", 1, 100);
    assertString(option.value, "Option value", 1, 100);

    if (option.description !== undefined) {
        assertString(option.description, "Option description", 1, 100);
    }

    if (option.emoji !== undefined) {
        validateEmoji(option.emoji);
    }

    if (option.default !== undefined) {
        assertBoolean(option.default, "Option default");
    }
};

export const validateSelect = (
    select: APISelectMenuComponent | Omit<APISelectMenuComponent, "custom_id">,
    requireCustomId: boolean,
) => {
    const customId = "custom_id" in select ? select.custom_id : undefined;

    if (requireCustomId || customId !== undefined) {
        assertString(customId, "Select custom_id", 1, 100);
    }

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
        assertBoolean(select.disabled, "Select disabled");
    }

    if (select.required !== undefined) {
        assertBoolean(select.required, "Select required");
    }

    if (select.type === ComponentType.StringSelect) {
        const stringSelect = select as APIStringSelectComponent;

        if (
            stringSelect.options.length < 1 ||
            stringSelect.options.length > 25
        ) {
            throw new RangeError(
                "String select menus require between 1 and 25 options.",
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

        for (const option of stringSelect.options) {
            validateSelectOption(option);
        }

        return;
    }

    if ("default_values" in select && select.default_values !== undefined) {
        if (select.default_values.length > 25) {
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

        for (const entry of select.default_values) {
            assertSnowflake(entry.id, "Select default value id");
        }
    }

    if (select.type === ComponentType.ChannelSelect) {
        const channelSelect = select as APIChannelSelectComponent;

        if (channelSelect.channel_types !== undefined) {
            if (!Array.isArray(channelSelect.channel_types)) {
                throw new TypeError("Select channel_types must be an array.");
            }

            for (const channelType of channelSelect.channel_types) {
                if (
                    typeof channelType !== "number" ||
                    !validChannelTypes.has(channelType)
                ) {
                    throw new RangeError("Invalid channel type.");
                }
            }
        }
    }
};

export const validateActionRow = (
    row: APIActionRowComponent<APIComponentInMessageActionRow>,
) => {
    if (row.components.length < 1 || row.components.length > 5) {
        throw new RangeError("Action rows require between 1 and 5 components.");
    }

    const hasSelect = row.components.some(
        component => component.type !== ComponentType.Button,
    );

    if (hasSelect && row.components.length !== 1) {
        throw new RangeError(
            "Action rows containing a select menu can hold only that select menu.",
        );
    }

    for (const component of row.components) {
        if (component.type === ComponentType.Button) {
            validateButton(component, true);
        } else {
            validateSelect(component, true);
        }
    }
};

export const validateTextInput = (input: APITextInputComponent) => {
    assertString(input.custom_id, "Text input custom_id", 1, 100);

    if (
        input.style !== TextInputStyle.Short &&
        input.style !== TextInputStyle.Paragraph
    ) {
        throw new RangeError("Text input style must be short or paragraph.");
    }

    if (input.required !== undefined) {
        assertBoolean(input.required, "Text input required");
    }

    if (input.placeholder !== undefined) {
        assertString(input.placeholder, "Text input placeholder", 0, 100);
    }

    if (input.value !== undefined) {
        assertString(input.value, "Text input value", 0, 4_000);
    }

    if (input.min_length !== undefined) {
        assertInteger(input.min_length, "Text input min_length", 0, 4_000);
    }

    if (input.max_length !== undefined) {
        assertInteger(input.max_length, "Text input max_length", 1, 4_000);
    }

    if (
        input.min_length !== undefined &&
        input.max_length !== undefined &&
        input.min_length > input.max_length
    ) {
        throw new RangeError(
            "Text input min_length must not exceed max_length.",
        );
    }
};

export const validateFileUpload = (upload: APIFileUploadComponent) => {
    assertString(upload.custom_id, "File upload custom_id", 1, 100);

    if (upload.required !== undefined) {
        assertBoolean(upload.required, "File upload required");
    }

    if (upload.min_values !== undefined) {
        assertInteger(upload.min_values, "File upload min_values", 0, 10);
    }

    if (upload.max_values !== undefined) {
        assertInteger(upload.max_values, "File upload max_values", 1, 10);
    }

    if (
        upload.min_values !== undefined &&
        upload.max_values !== undefined &&
        upload.min_values > upload.max_values
    ) {
        throw new RangeError(
            "File upload min_values must not exceed max_values.",
        );
    }

    if (upload.file_types !== undefined) {
        if (
            !Array.isArray(upload.file_types) ||
            upload.file_types.length < 1 ||
            upload.file_types.length > 10 ||
            !upload.file_types.every(
                item => typeof item === "string" && item.length > 0,
            )
        ) {
            throw new RangeError(
                "File upload file_types must contain between 1 and 10 strings.",
            );
        }
    }
};

export const validateRadioGroup = (group: APIRadioGroupComponent) => {
    assertString(group.custom_id, "Radio group custom_id", 1, 100);

    if (group.required !== undefined) {
        assertBoolean(group.required, "Radio group required");
    }

    if (group.options.length < 2 || group.options.length > 10) {
        throw new RangeError("Radio groups require between 2 and 10 options.");
    }

    let defaults = 0;

    for (const option of group.options) {
        assertString(option.label, "Radio option label", 1, 100);
        assertString(option.value, "Radio option value", 1, 100);

        if (option.description !== undefined) {
            assertString(
                option.description,
                "Radio option description",
                1,
                100,
            );
        }

        if (option.default !== undefined) {
            assertBoolean(option.default, "Radio option default");

            if (option.default) {
                defaults++;
            }
        }
    }

    if (defaults > 1) {
        throw new RangeError("Radio groups allow at most one default option.");
    }
};

export const validateCheckboxGroup = (group: APICheckboxGroupComponent) => {
    assertString(group.custom_id, "Checkbox group custom_id", 1, 100);

    if (group.required !== undefined) {
        assertBoolean(group.required, "Checkbox group required");
    }

    if (group.options.length < 1 || group.options.length > 10) {
        throw new RangeError(
            "Checkbox groups require between 1 and 10 options.",
        );
    }

    if (group.min_values !== undefined) {
        assertInteger(group.min_values, "Checkbox group min_values", 0, 10);
    }

    if (group.max_values !== undefined) {
        assertInteger(group.max_values, "Checkbox group max_values", 1, 10);
    }

    if (
        group.min_values !== undefined &&
        group.max_values !== undefined &&
        group.min_values > group.max_values
    ) {
        throw new RangeError(
            "Checkbox group min_values must not exceed max_values.",
        );
    }

    if (
        group.min_values !== undefined &&
        group.min_values > group.options.length
    ) {
        throw new RangeError(
            "Checkbox group min_values must not exceed the number of options.",
        );
    }

    for (const option of group.options) {
        assertString(option.label, "Checkbox option label", 1, 100);
        assertString(option.value, "Checkbox option value", 1, 100);

        if (option.description !== undefined) {
            assertString(
                option.description,
                "Checkbox option description",
                1,
                100,
            );
        }

        if (option.default !== undefined) {
            assertBoolean(option.default, "Checkbox option default");
        }
    }
};

export const validateCheckbox = (checkbox: APICheckboxComponent) => {
    assertString(checkbox.custom_id, "Checkbox custom_id", 1, 100);

    if (checkbox.default !== undefined) {
        assertBoolean(checkbox.default, "Checkbox default");
    }
};

export const validateTextDisplay = (display: APITextDisplayComponent) => {
    assertString(display.content, "Text display content", 1, 4_000);
};

export const validateModal = (
    modal:
        | APIModalInteractionResponseCallbackData
        | Omit<APIModalInteractionResponseCallbackData, "custom_id">,
    requireCustomId: boolean,
) => {
    const customId = "custom_id" in modal ? modal.custom_id : undefined;

    if (requireCustomId || customId !== undefined) {
        assertString(customId, "Modal custom_id", 1, 100);
    }

    assertString(modal.title, "Modal title", 1, 45);

    if (modal.components.length < 1 || modal.components.length > 5) {
        throw new RangeError("Modals require between 1 and 5 components.");
    }

    for (const entry of modal.components) {
        if (entry.type === ComponentType.TextDisplay) {
            validateTextDisplay(entry);
            continue;
        }

        if (entry.type !== ComponentType.Label) {
            throw new TypeError(
                "Modal components must be labels or text displays.",
            );
        }

        assertString(entry.label, "Modal label", 1, 45);

        if (entry.description !== undefined) {
            assertString(entry.description, "Modal label description", 1, 100);
        }

        const control = entry.component;

        switch (control.type) {
            case ComponentType.TextInput:
                validateTextInput(control);
                break;
            case ComponentType.FileUpload:
                validateFileUpload(control);
                break;
            case ComponentType.RadioGroup:
                validateRadioGroup(control);
                break;
            case ComponentType.CheckboxGroup:
                validateCheckboxGroup(control);
                break;
            case ComponentType.Checkbox:
                validateCheckbox(control);
                break;
            case ComponentType.StringSelect:
            case ComponentType.UserSelect:
            case ComponentType.RoleSelect:
            case ComponentType.MentionableSelect:
            case ComponentType.ChannelSelect:
                validateSelect(control, true);
                break;
            default:
                throw new TypeError("Unsupported modal control.");
        }
    }
};

const validateMedia = (
    url: unknown,
    description: unknown,
    spoiler: unknown,
    name: string,
) => {
    assertUrl(url, `${name} url`, ["http:", "https:", "attachment:"]);

    if (description !== undefined) {
        assertString(description, `${name} description`, 1, 1_024);
    }

    if (spoiler !== undefined) {
        assertBoolean(spoiler, `${name} spoiler`);
    }
};

const validateThumbnail = (thumbnail: APIThumbnailComponent) => {
    validateMedia(
        thumbnail.media.url,
        thumbnail.description,
        thumbnail.spoiler,
        "Thumbnail",
    );
};

const validateMediaGallery = (gallery: APIMediaGalleryComponent) => {
    if (gallery.items.length < 1 || gallery.items.length > 10) {
        throw new RangeError("Media galleries require between 1 and 10 items.");
    }

    for (const item of gallery.items) {
        validateMedia(
            item.media.url,
            item.description,
            item.spoiler,
            "Media gallery item",
        );
    }
};

const validateSeparator = (separator: APISeparatorComponent) => {
    if (separator.divider !== undefined) {
        assertBoolean(separator.divider, "Separator divider");
    }

    if (
        separator.spacing !== undefined &&
        separator.spacing !== SeparatorSpacingSize.Small &&
        separator.spacing !== SeparatorSpacingSize.Large
    ) {
        throw new RangeError("Separator spacing must be small or large.");
    }
};

const validateSection = (section: APISectionComponent) => {
    if (section.components.length < 1 || section.components.length > 3) {
        throw new RangeError("Sections require between 1 and 3 text displays.");
    }

    for (const display of section.components) {
        validateTextDisplay(display);
    }

    if (section.accessory.type === ComponentType.Thumbnail) {
        validateThumbnail(section.accessory);
    } else {
        validateButton(section.accessory, true);
    }
};

const validateContainer = (container: APIContainerComponent) => {
    if (
        container.accent_color !== undefined &&
        container.accent_color !== null
    ) {
        assertInteger(
            container.accent_color,
            "Container accent_color",
            0,
            0xffffff,
        );
    }

    if (container.spoiler !== undefined) {
        assertBoolean(container.spoiler, "Container spoiler");
    }

    if (container.components.length < 1) {
        throw new RangeError("Containers require at least one component.");
    }

    for (const child of container.components) {
        validateLayoutComponent(child);
    }
};

export const validateLayoutComponent = (
    component: APIMessageTopLevelComponent,
) => {
    switch (component.type) {
        case ComponentType.TextDisplay:
            validateTextDisplay(component);
            break;
        case ComponentType.Section:
            validateSection(component);
            break;
        case ComponentType.MediaGallery:
            validateMediaGallery(component);
            break;
        case ComponentType.Separator:
            validateSeparator(component);
            break;
        case ComponentType.ActionRow:
            validateActionRow(component);
            break;
        case ComponentType.Container:
            validateContainer(component);
            break;
        default:
            throw new TypeError("Unsupported layout component.");
    }
};
