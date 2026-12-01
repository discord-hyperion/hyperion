import {
    type APIModalInteractionResponseCallbackData,
    TextInputStyle,
} from "discord-api-types/v10";
import { Modal, renderModal } from "../lib/index.ts";

const nativeStyle: TextInputStyle = TextInputStyle.Paragraph;
renderModal(
    <Modal customId="id" title="Title">
        <Modal.Label text="Name">
            <Modal.TextInput customId="name" style={nativeStyle} />
        </Modal.Label>
        <Modal.Label text="Severity">
            <Modal.RadioGroup customId="severity" required={false}>
                <Modal.RadioGroup.Option
                    label="Low"
                    value="low"
                    description="No rush"
                    default
                />
                <Modal.RadioGroup.Option label="High" value="high" />
            </Modal.RadioGroup>
        </Modal.Label>
        <Modal.Label text="Tags">
            <Modal.CheckboxGroup
                customId="tags"
                minValues={0}
                maxValues={2}
                required={false}
            >
                <Modal.CheckboxGroup.Option
                    label="Bug"
                    value="bug"
                    default={false}
                />
            </Modal.CheckboxGroup>
        </Modal.Label>
        <Modal.Label text="Notify me">
            <Modal.Checkbox customId="notify" default />
        </Modal.Label>
    </Modal>,
) satisfies APIModalInteractionResponseCallbackData;

// Params templates may omit customId on Modal.
const templateModal = <Modal title="Title" />;
// @ts-expect-error Text input IDs are explicit.
const missingInputId = <Modal.TextInput />;
// @ts-expect-error No numeric ID API is exposed.
const numericId = <Modal.TextInput customId="id" id={1} />;
// @ts-expect-error Style strings are restricted.
const invalidStyle = <Modal.TextInput customId="id" style="multiline" />;
// @ts-expect-error Placeholder is plain text.
const invalidPlaceholder = <Modal.TextInput customId="x" placeholder={1} />;
// @ts-expect-error Initial values are plain text.
const invalidValue = <Modal.TextInput customId="id" value={1} />;
// @ts-expect-error Text inputs are leaf controls.
const children = <Modal.TextInput customId="id" children="value" />;
// @ts-expect-error Submission schemas are outside the authoring API.
const schema = <Modal customId="id" title="Title" schema={{}} />;
// @ts-expect-error Radio groups require a customId.
const missingRadioId = <Modal.RadioGroup />;
// @ts-expect-error Radio groups do not support minValues.
const radioMin = <Modal.RadioGroup customId="r" minValues={1} />;
const radioOptionChild = (
    // @ts-expect-error Radio group options are leaf nodes.
    <Modal.RadioGroup.Option label="A" value="a">
        Text
    </Modal.RadioGroup.Option>
);
const radioOptionEmoji = (
    // @ts-expect-error Radio group options do not accept emoji.
    <Modal.RadioGroup.Option label="A" value="a" emoji={{ name: "✅" }} />
);
// @ts-expect-error Checkbox groups require a customId.
const missingCheckboxGroupId = <Modal.CheckboxGroup />;
const checkboxOptionChild = (
    // @ts-expect-error Checkbox group options are leaf nodes.
    <Modal.CheckboxGroup.Option label="A" value="a">
        Text
    </Modal.CheckboxGroup.Option>
);
// @ts-expect-error Checkboxes require a customId.
const missingCheckboxId = <Modal.Checkbox />;
// @ts-expect-error Checkboxes are leaf controls.
const checkboxChildren = <Modal.Checkbox customId="c">Label</Modal.Checkbox>;
// @ts-expect-error Checkboxes do not accept required.
const checkboxRequired = <Modal.Checkbox customId="c" required />;
void [
    templateModal,
    missingInputId,
    numericId,
    invalidStyle,
    invalidPlaceholder,
    invalidValue,
    children,
    schema,
    missingRadioId,
    radioMin,
    radioOptionChild,
    radioOptionEmoji,
    missingCheckboxGroupId,
    checkboxOptionChild,
    missingCheckboxId,
    checkboxChildren,
    checkboxRequired,
];
