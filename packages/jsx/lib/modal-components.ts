import type { FileUploadType, TextInputStyle } from "discord-api-types/v10";
import { type Child, primitive } from "./runtime.ts";

type Children = { children?: Child };

type ChoiceOptionProps = {
    label: string;
    value: string;
    description?: string | undefined;
    default?: boolean | undefined;
    children?: never;
};

const choiceOptionProps = ["label", "value", "description", "default"] as const;

export const Modal = Object.assign(
    primitive<Children & { customId?: string | undefined; title: string }>(
        "Modal",
        ["children", "customId", "title"],
    ),
    {
        Label: primitive<Children & { text: string; description?: string }>(
            "Modal.Label",
            ["children", "text", "description"],
        ),
        TextInput: primitive<{
            customId: string;
            style?: "short" | "paragraph" | TextInputStyle;
            required?: boolean;
            placeholder?: string;
            value?: string;
            minLength?: number;
            maxLength?: number;
        }>("Modal.TextInput", [
            "customId",
            "style",
            "required",
            "placeholder",
            "value",
            "minLength",
            "maxLength",
        ]),
        TextDisplay: primitive<Children>("Modal.TextDisplay", ["children"]),
        FileUpload: primitive<{
            customId: string;
            minValues?: number | undefined;
            maxValues?: number | undefined;
            required?: boolean | undefined;
            fileTypes?: readonly FileUploadType[] | undefined;
        }>("Modal.FileUpload", [
            "customId",
            "minValues",
            "maxValues",
            "required",
            "fileTypes",
        ]),
        RadioGroup: Object.assign(
            primitive<
                Children & {
                    customId: string;
                    required?: boolean | undefined;
                }
            >("Modal.RadioGroup", ["children", "customId", "required"]),
            {
                Option: primitive<ChoiceOptionProps>(
                    "Modal.RadioGroup.Option",
                    choiceOptionProps,
                ),
            },
        ),
        CheckboxGroup: Object.assign(
            primitive<
                Children & {
                    customId: string;
                    minValues?: number | undefined;
                    maxValues?: number | undefined;
                    required?: boolean | undefined;
                }
            >("Modal.CheckboxGroup", [
                "children",
                "customId",
                "minValues",
                "maxValues",
                "required",
            ]),
            {
                Option: primitive<ChoiceOptionProps>(
                    "Modal.CheckboxGroup.Option",
                    choiceOptionProps,
                ),
            },
        ),
        Checkbox: primitive<{
            customId: string;
            default?: boolean | undefined;
            children?: never;
        }>("Modal.Checkbox", ["customId", "default"]),
    },
);
