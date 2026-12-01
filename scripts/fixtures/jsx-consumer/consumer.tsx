import {
    ActionRow,
    Bold,
    Button,
    ChannelSelect,
    type Component,
    Container,
    Embed,
    MentionableSelect,
    Modal,
    RoleSelect,
    renderButton,
    renderChannelSelect,
    renderComponents,
    renderEmbed,
    renderMentionableSelect,
    renderMessage,
    renderModal,
    renderRoleSelect,
    renderStringSelect,
    renderUserSelect,
    StringSelect,
    TextDisplay,
    UserSelect,
} from "@hyperion-js/jsx";

const View: Component<{ name: string }> = ({ name }) => (
    <Embed>
        <Embed.Title>{name}</Embed.Title>
        <Embed.Field name={<Bold>Status</Bold>}>Ready</Embed.Field>
    </Embed>
);
const embed = renderEmbed(<View name="Standalone TSX" />);

if (embed.title !== "Standalone TSX") {
    throw new Error("Unexpected JSX output.");
}

const modal = renderModal(
    <Modal customId="standalone.modal" title="Standalone modal">
        <Modal.TextDisplay>
            <Bold>Instructions</Bold>
        </Modal.TextDisplay>
        <Modal.Label text="Name">
            <Modal.TextInput customId="name" />
        </Modal.Label>
        <Modal.Label text="Priority">
            <Modal.RadioGroup customId="priority">
                <Modal.RadioGroup.Option label="Low" value="low" default />
                <Modal.RadioGroup.Option label="High" value="high" />
            </Modal.RadioGroup>
        </Modal.Label>
        <Modal.Label text="Tags">
            <Modal.CheckboxGroup customId="tags" minValues={0} maxValues={2}>
                <Modal.CheckboxGroup.Option label="Bug" value="bug" />
            </Modal.CheckboxGroup>
        </Modal.Label>
        <Modal.Label text="Notify">
            <Modal.Checkbox customId="notify" default />
        </Modal.Label>
    </Modal>,
);

if (modal.custom_id !== "standalone.modal" || modal.components.length !== 5) {
    throw new Error("Unexpected modal output.");
}

const templateModal = renderModal(
    <Modal title="Params modal">
        <Modal.Label text="Name">
            <Modal.TextInput customId="name" />
        </Modal.Label>
    </Modal>,
);

if ("custom_id" in templateModal) {
    throw new Error("Expected template modal to omit custom_id.");
}

const negativeTypes = () => {
    // @ts-expect-error The exported JSX types reject invalid props.
    const invalid = <Embed colour={1} />;
    const Async = async () => <Embed />;
    // @ts-expect-error Asynchronous components are unsupported.
    const asynchronous = <Async />;
    // @ts-expect-error Intrinsic HTML is unsupported.
    const intrinsic = <div />;
    // @ts-expect-error Modal input IDs are required in the published authoring types.
    const missingId = <Modal.TextInput />;
    // @ts-expect-error Public style conveniences are restricted.
    const badStyle = <Modal.TextInput customId="id" style="multiline" />;
    void [invalid, asynchronous, intrinsic, missingId, badStyle];
};
void negativeTypes;

const interactiveButton = renderButton(
    <Button customId="standalone.refresh" style="primary">
        Refresh
    </Button>,
);
const rows = renderComponents(
    <ActionRow>
        <Button
            customId="standalone.refresh"
            style="secondary"
            emoji={{ name: "🔄" }}
        />
        <Button url="https://example.com">Open</Button>
        <Button skuId="123456789012345678" />
    </ActionRow>,
);

if (interactiveButton.custom_id !== "standalone.refresh" || rows.length !== 1) {
    throw new Error("Unexpected button output.");
}

const invalidButtonTypes = () => {
    // @ts-expect-error Interactive styles are required in published types.
    const missingStyle = <Button customId="missing">Missing</Button>;
    const conflicting = {
        url: "https://example.com",
        customId: "bad",
        children: "Bad",
    };
    // @ts-expect-error Link/custom-ID variants cannot be combined.
    conflicting satisfies Parameters<typeof Button>[0];
    // @ts-expect-error Premium buttons cannot carry labels.
    const labeledPremium = <Button skuId="123456789012345678">Buy</Button>;
    // @ts-expect-error Checkboxes do not accept children.
    const checkboxChild = <Modal.Checkbox customId="c">Label</Modal.Checkbox>;
    void [missingStyle, conflicting, labeledPremium, checkboxChild];
};
void invalidButtonTypes;

const select = renderStringSelect(
    <StringSelect
        customId="standalone.priority"
        minValues={0}
        maxValues={1}
        disabled={false}
    >
        <StringSelect.Option label="Low" value="low" default={false} />
        <StringSelect.Option
            label="High"
            value="high"
            default
            emoji={{ name: "🔴" }}
        />
    </StringSelect>,
);
const selectRows = renderComponents(
    <ActionRow>
        <StringSelect customId="standalone.priority">
            <StringSelect.Option label="Low" value="low" />
        </StringSelect>
    </ActionRow>,
);

if (select.options.length !== 2 || selectRows.length !== 1) {
    throw new Error("Unexpected string select output.");
}

const entitySelects = [
    renderUserSelect(<UserSelect customId="standalone.user" />),
    renderRoleSelect(<RoleSelect customId="standalone.role" />),
    renderMentionableSelect(
        <MentionableSelect customId="standalone.mentionable" />,
    ),
    renderChannelSelect(<ChannelSelect customId="standalone.channel" />),
];

if (
    entitySelects.map(menu => menu.custom_id).join() !==
    "standalone.user,standalone.role,standalone.mentionable,standalone.channel"
) {
    throw new Error("Unexpected entity select output.");
}

const layout = renderMessage(
    <Container>
        <TextDisplay>Standalone layout</TextDisplay>
    </Container>,
);

if (layout.flags[0] !== "IsComponentsV2") {
    throw new Error("Unexpected layout output.");
}

const invalidSelectTypes = () => {
    const optionChildren = { label: "Low", value: "low", children: "text" };
    // @ts-expect-error Options do not accept text children.
    optionChildren satisfies Parameters<typeof StringSelect.Option>[0];
    // @ts-expect-error Entity-select defaults are ID strings.
    ({ customId: "assignee", defaultUsers: [1] }) satisfies Parameters<
        typeof UserSelect
    >[0];
    // @ts-expect-error renderMessage() no longer accepts an ephemeral option.
    renderMessage(<TextDisplay>No</TextDisplay>, { ephemeral: true });
};
void invalidSelectTypes;
