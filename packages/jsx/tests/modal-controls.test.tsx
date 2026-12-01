import assert from "node:assert/strict";
import { test } from "node:test";
import { ComponentType } from "discord-api-types/v10";
import {
    ActionRow,
    Button,
    ChannelSelect,
    Container,
    JSXRenderError,
    MentionableSelect,
    Modal,
    RoleSelect,
    renderComponents,
    renderMessage,
    renderModal,
    StringSelect,
    UserSelect,
} from "../lib/index.ts";
import { jsx } from "../lib/jsx-runtime.ts";

const fails = (run: () => unknown, path: RegExp, message?: RegExp) =>
    assert.throws(run, error => {
        assert.ok(error instanceof JSXRenderError);
        assert.match(error.path, path);

        if (message) {
            assert.match(error.message, message);
        }

        return true;
    });

const form = (...controls: unknown[]) => (
    <Modal customId="ticket.create" title="New ticket">
        {controls.map((control, index) => (
            <Modal.Label key={index} text={`Field ${index}`}>
                {control as never}
            </Modal.Label>
        ))}
    </Modal>
);

test("entity selects render Discord API data with their defaults in a row", () => {
    const rows = renderComponents([
        <ActionRow>
            <UserSelect
                customId="assignee"
                placeholder="Pick someone"
                defaultUsers={["1"]}
                maxValues={2}
            />
        </ActionRow>,
        <ActionRow>
            <RoleSelect customId="roles" defaultRoles={["2"]} />
        </ActionRow>,
        <ActionRow>
            <MentionableSelect
                customId="notify"
                defaultUsers={["3"]}
                defaultRoles={["4"]}
            />
        </ActionRow>,
        <ActionRow>
            <ChannelSelect
                customId="channel"
                defaultChannels={["5"]}
                channelTypes={[0]}
                disabled
            />
        </ActionRow>,
    ]);
    const controls = rows.map(row => row.components[0]);

    assert.deepEqual(controls, [
        {
            type: ComponentType.UserSelect,
            custom_id: "assignee",
            placeholder: "Pick someone",
            max_values: 2,
            default_values: [{ id: "1", type: "user" }],
        },
        {
            type: ComponentType.RoleSelect,
            custom_id: "roles",
            default_values: [{ id: "2", type: "role" }],
        },
        {
            type: ComponentType.MentionableSelect,
            custom_id: "notify",
            default_values: [
                { id: "3", type: "user" },
                { id: "4", type: "role" },
            ],
        },
        {
            type: ComponentType.ChannelSelect,
            custom_id: "channel",
            default_values: [{ id: "5", type: "channel" }],
            channel_types: [0],
            disabled: true,
        },
    ]);
});

test("message renders reject duplicate IDs, uploads, and malformed defaults", () => {
    fails(
        () =>
            renderComponents([
                <ActionRow>
                    <UserSelect customId="pick" />
                </ActionRow>,
                <ActionRow>
                    <Button customId="pick" style="primary">
                        Go
                    </Button>
                </ActionRow>,
            ]),
        /components\[1\]/,
        /Duplicate component custom ID/,
    );
    fails(
        () =>
            renderComponents(
                <ActionRow>
                    <Modal.FileUpload customId="files" />
                </ActionRow>,
            ),
        /components\[0\]\.children\[0\]/,
        /only appear in a modal Label/,
    );
    fails(
        () =>
            renderMessage(
                <Container>
                    <Modal.FileUpload customId="files" />
                </Container>,
            ),
        /Container/,
        /only appear in a modal Label/,
    );
    fails(
        () =>
            renderMessage(
                <Container>
                    <RoleSelect customId="roles" />
                </Container>,
            ),
        /Container/,
        /RoleSelect must be inside an ActionRow/,
    );
    fails(
        () =>
            renderComponents(
                <ActionRow>
                    {jsx(UserSelect, { customId: "pick", defaultUsers: [1] })}
                </ActionRow>,
            ),
        /UserSelect\.defaultUsers$/,
        /array of ID strings/,
    );
});

test("required passes through in messages, where Discord ignores it", () => {
    const [select] = renderComponents(
        <ActionRow>
            <UserSelect customId="pick" required={false} />
        </ActionRow>,
    ).map(row => row.components[0] as { required?: boolean });

    assert.equal(select?.required, false);
});

test("modal labels hold every modal control", () => {
    const controlsOf = (view: ReturnType<typeof form>) =>
        renderModal(view).components.map(
            // Every rendered child here is a label.
            label =>
                (label as unknown as { component: Record<string, unknown> })
                    .component,
        );
    // A modal holds at most five components, so the controls use two forms.
    const first = controlsOf(
        form(
            <Modal.TextInput customId="title" />,
            <StringSelect customId="priority" required={false}>
                <StringSelect.Option label="Low" value="low" />
            </StringSelect>,
            <UserSelect customId="assignee" defaultUsers={["1"]} />,
            <RoleSelect customId="roles" />,
            <MentionableSelect customId="notify" />,
        ),
    );
    const second = controlsOf(
        form(
            <ChannelSelect customId="channel" channelTypes={[0]} />,
            <Modal.FileUpload
                customId="files"
                minValues={0}
                maxValues={3}
                required={false}
                fileTypes={["image", ".pdf"]}
            />,
            <Modal.RadioGroup customId="severity" required={false}>
                <Modal.RadioGroup.Option
                    label="Low"
                    value="low"
                    description="No rush"
                    default
                />
                <Modal.RadioGroup.Option label="High" value="high" />
            </Modal.RadioGroup>,
            <Modal.CheckboxGroup
                customId="tags"
                minValues={1}
                maxValues={2}
                required
            >
                <Modal.CheckboxGroup.Option
                    label="Bug"
                    value="bug"
                    description="Something is broken"
                    default
                />
                <Modal.CheckboxGroup.Option
                    label="Docs"
                    value="docs"
                    default={false}
                />
            </Modal.CheckboxGroup>,
            <Modal.Checkbox customId="notify" default />,
        ),
    );

    assert.deepEqual(
        [...first, ...second].map(control => control.type),
        [
            ComponentType.TextInput,
            ComponentType.StringSelect,
            ComponentType.UserSelect,
            ComponentType.RoleSelect,
            ComponentType.MentionableSelect,
            ComponentType.ChannelSelect,
            ComponentType.FileUpload,
            ComponentType.RadioGroup,
            ComponentType.CheckboxGroup,
            ComponentType.Checkbox,
        ],
    );
    assert.equal(first[1]?.required, false);
    assert.deepEqual(second[1], {
        type: ComponentType.FileUpload,
        custom_id: "files",
        min_values: 0,
        max_values: 3,
        required: false,
        file_types: ["image", ".pdf"],
    });
    assert.deepEqual(second[2], {
        type: ComponentType.RadioGroup,
        custom_id: "severity",
        required: false,
        options: [
            {
                label: "Low",
                value: "low",
                description: "No rush",
                default: true,
            },
            { label: "High", value: "high" },
        ],
    });
    assert.deepEqual(second[3], {
        type: ComponentType.CheckboxGroup,
        custom_id: "tags",
        min_values: 1,
        max_values: 2,
        required: true,
        options: [
            {
                label: "Bug",
                value: "bug",
                description: "Something is broken",
                default: true,
            },
            { label: "Docs", value: "docs", default: false },
        ],
    });
    assert.deepEqual(second[4], {
        type: ComponentType.Checkbox,
        custom_id: "notify",
        default: true,
    });
});

test("modal radio groups, checkbox groups, and checkboxes enforce options, limits, and placement", () => {
    // Radio groups require 2-10 options, at most one default, and unique values without leaking them.
    fails(
        () =>
            renderModal(
                form(
                    <Modal.RadioGroup customId="severity">
                        <Modal.RadioGroup.Option label="Only" value="only" />
                    </Modal.RadioGroup>,
                ),
            ),
        /^Modal$/,
        /validation failed/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.RadioGroup customId="severity">
                        {Array.from({ length: 11 }, (_, i) => (
                            <Modal.RadioGroup.Option
                                key={i}
                                label={`Opt ${i}`}
                                value={`v${i}`}
                            />
                        ))}
                    </Modal.RadioGroup>,
                ),
            ),
        /^Modal$/,
        /validation failed/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.RadioGroup customId="severity">
                        <Modal.RadioGroup.Option
                            label="Low"
                            value="low"
                            default
                        />
                        <Modal.RadioGroup.Option
                            label="High"
                            value="high"
                            default
                        />
                    </Modal.RadioGroup>,
                ),
            ),
        /^Modal$/,
        /validation failed/,
    );
    assert.throws(
        () =>
            renderModal(
                form(
                    <Modal.RadioGroup customId="severity">
                        <Modal.RadioGroup.Option
                            label="A"
                            value="secret-value"
                        />
                        <Modal.RadioGroup.Option
                            label="B"
                            value="secret-value"
                        />
                    </Modal.RadioGroup>,
                ),
            ),
        error => {
            assert.ok(error instanceof JSXRenderError);
            assert.match(error.path, /RadioGroup\.options\[1\]$/);
            assert.match(error.message, /first declared at .*options\[0\]/);
            assert.ok(!error.message.includes("secret-value"));

            return true;
        },
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.RadioGroup customId="severity">
                        <Modal.CheckboxGroup.Option label="Wrong" value="x" />
                        <Modal.RadioGroup.Option label="Ok" value="y" />
                    </Modal.RadioGroup>,
                ),
            ),
        /RadioGroup\.options\[0\]$/,
        /Expected a Modal\.RadioGroup\.Option/,
    );

    // Checkbox groups require 1-10 options, valid min/max bounds, and unique values.
    fails(
        () => renderModal(form(<Modal.CheckboxGroup customId="tags" />)),
        /^Modal$/,
        /validation failed/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.CheckboxGroup
                        customId="tags"
                        minValues={3}
                        maxValues={2}
                    >
                        <Modal.CheckboxGroup.Option label="A" value="a" />
                        <Modal.CheckboxGroup.Option label="B" value="b" />
                        <Modal.CheckboxGroup.Option label="C" value="c" />
                    </Modal.CheckboxGroup>,
                ),
            ),
        /^Modal$/,
        /validation failed/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.CheckboxGroup customId="tags" minValues={2}>
                        <Modal.CheckboxGroup.Option label="A" value="a" />
                    </Modal.CheckboxGroup>,
                ),
            ),
        /^Modal$/,
        /validation failed/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.CheckboxGroup customId="tags">
                        <Modal.RadioGroup.Option label="Wrong" value="x" />
                    </Modal.CheckboxGroup>,
                ),
            ),
        /CheckboxGroup\.options\[0\]$/,
        /Expected a Modal\.CheckboxGroup\.Option/,
    );
    assert.throws(
        () =>
            renderModal(
                form(
                    <Modal.CheckboxGroup customId="tags">
                        <Modal.CheckboxGroup.Option
                            label="A"
                            value="secret-tag"
                        />
                        <Modal.CheckboxGroup.Option
                            label="B"
                            value="secret-tag"
                        />
                    </Modal.CheckboxGroup>,
                ),
            ),
        error => {
            assert.ok(error instanceof JSXRenderError);
            assert.match(error.path, /CheckboxGroup\.options\[1\]$/);
            assert.ok(!error.message.includes("secret-tag"));

            return true;
        },
    );

    // Checkboxes reject non-boolean defaults and children, and share modal-wide custom ID uniqueness.
    fails(
        () =>
            renderModal(
                form(jsx(Modal.Checkbox, { customId: "ok", default: "yes" })),
            ),
        /^Modal$/,
        /validation failed/,
    );
    fails(
        () =>
            renderModal(
                form(jsx(Modal.Checkbox, { customId: "ok", children: "Text" })),
            ),
        /Modal\.children\[0\]\.Label/,
        /Unknown prop "children"/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.Checkbox customId="same" />,
                    <Modal.RadioGroup customId="same">
                        <Modal.RadioGroup.Option label="A" value="a" />
                        <Modal.RadioGroup.Option label="B" value="b" />
                    </Modal.RadioGroup>,
                ),
            ),
        /Modal\.children\[1\]\.Label\.RadioGroup$/,
        /Duplicate control custom ID; first declared at Modal\.children\[0\]\.Label\.Checkbox/,
    );

    // Modal-only controls are rejected in message action rows and layouts.
    for (const control of [
        <Modal.RadioGroup customId="r">
            <Modal.RadioGroup.Option label="A" value="a" />
            <Modal.RadioGroup.Option label="B" value="b" />
        </Modal.RadioGroup>,
        <Modal.CheckboxGroup customId="g">
            <Modal.CheckboxGroup.Option label="A" value="a" />
        </Modal.CheckboxGroup>,
        <Modal.Checkbox customId="c" />,
    ]) {
        fails(
            () => renderComponents(<ActionRow>{control}</ActionRow>),
            /components\[0\]\.children\[0\]/,
            /only appear in a modal Label/,
        );
        fails(
            () => renderMessage(<Container>{control}</Container>),
            /Container/,
            /only appear in a modal Label/,
        );
    }
});

test("modal renders reject disabled selects, missing control customId, duplicate IDs, and extra controls", () => {
    fails(
        () => renderModal(form(<UserSelect customId="pick" disabled />)),
        /Modal\.children\[0\]\.Label\.UserSelect\.disabled$/,
        /Modals can't contain disabled components/,
    );
    fails(
        () => renderModal(form(<UserSelect />)),
        /Modal\.children\[0\]\.Label\.UserSelect\.customId$/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Modal.TextInput customId="same" />,
                    <Modal.FileUpload customId="same" />,
                ),
            ),
        /Modal\.children\[1\]\.Label\.FileUpload$/,
        /Duplicate control custom ID; first declared at Modal\.children\[0\]\.Label\.TextInput/,
    );
    fails(
        () =>
            renderModal(
                <Modal customId="ticket.create" title="New ticket">
                    <Modal.Label text="Two">
                        <RoleSelect customId="a" />
                        <RoleSelect customId="b" />
                    </Modal.Label>
                </Modal>,
            ),
        /Modal\.children\[0\]\.Label$/,
        /exactly one modal control/,
    );
    fails(
        () =>
            renderModal(
                form(
                    <Button customId="go" style="primary">
                        Go
                    </Button>,
                ),
            ),
        /Modal\.children\[0\]\.Label$/,
        /exactly one modal control/,
    );
});
