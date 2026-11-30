/** Deferral modes supported on commands and subcommands. */
export type CommandDefer = boolean;

/**
 * Deferral modes supported on component and modal handlers.
 * `true` defers a reply; `"update"` defers an update to the source message.
 */
export type HandlerDefer = boolean | "update";

/** Validate handler-level deferral and visibility options. */
export const validateResponseOptions = <Defer extends HandlerDefer>(
    kind: string,
    options: { defer?: unknown; ephemeral?: unknown },
    { update = false } = {},
): { defer: Defer; ephemeral: boolean } => {
    if (options.defer === "update" && !update) {
        throw new TypeError(
            `${kind} cannot defer with "update"; there is no message to update.`,
        );
    }

    if (
        options.defer !== undefined &&
        typeof options.defer !== "boolean" &&
        options.defer !== "update"
    ) {
        throw new TypeError(
            update
                ? `${kind} defer must be a boolean or "update".`
                : `${kind} defer must be a boolean.`,
        );
    }

    if (
        options.ephemeral !== undefined &&
        typeof options.ephemeral !== "boolean"
    ) {
        throw new TypeError(`${kind} ephemeral must be a boolean.`);
    }

    return {
        defer: (options.defer ?? false) as Defer,
        ephemeral: options.ephemeral ?? true,
    };
};
