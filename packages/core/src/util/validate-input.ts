import type { CommandInputDefinition } from "../commands/command-input.ts";

/** Validate and snapshot input configuration without evaluating application code. */
export const validateInput = <Context>(
    input: CommandInputDefinition<Context> | undefined,
): CommandInputDefinition<Context> | undefined => {
    if (input === undefined) return undefined;

    if (!input || typeof input !== "object") {
        throw new TypeError("Input requires a schema configuration.");
    }

    const standard = input.schema?.["~standard"];

    if (standard?.version !== 1 || typeof standard.validate !== "function") {
        throw new TypeError("Input must implement Standard Schema v1.");
    }

    if ("defer" in input) {
        throw new TypeError(
            "Configure defer on the handler instead of on input.",
        );
    }

    if (input.resolve !== undefined && typeof input.resolve !== "function") {
        throw new TypeError("Input resolve must be a function.");
    }

    if ("resolvers" in input) {
        throw new TypeError(
            "Use input.resolve instead of per-option resolvers.",
        );
    }

    return Object.freeze({
        schema: input.schema,
        ...(input.resolve === undefined ? {} : { resolve: input.resolve }),
    });
};
