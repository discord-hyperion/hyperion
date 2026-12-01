import type { FileUploadType, TextInputStyle } from "discord-api-types/v10";
import { type Child, primitive } from "./runtime.ts";

type Children = { children?: Child };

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
    },
);
