import type { AnyInputDefinition } from "../components/handler-spec.ts";
import { validateInput } from "../util/validate-input.ts";

/** Validate configuration without evaluating schemas or application callbacks. */
export const validateCommandInput = (
    input: AnyInputDefinition | undefined,
    chatInput = true,
) => {
    if (input === undefined) return undefined;

    if (!chatInput) {
        throw new TypeError("Input schemas require a chat-input command.");
    }

    return validateInput(input);
};
