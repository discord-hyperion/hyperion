import type {
    CommandInputDefinition,
    CommandInputResolver,
    CommandInputResult,
} from "../commands/command-input.ts";
import type { InteractionContext } from "../contexts/index.ts";

/** Validate raw extracted input and run any optional resolver. */
export const resolveInput = async <Context extends InteractionContext>(
    definition: CommandInputDefinition<Context>,
    ctx: Context,
    extract: () => unknown,
): Promise<CommandInputResult<CommandInputDefinition<Context>>> => {
    const result = await definition.schema["~standard"].validate(extract());
    if (result.issues !== undefined) return [result.issues, undefined];

    // Heterogeneous registries erase callback argument types. Validation
    // establishes schema output before crossing this boundary.
    const value = definition.resolve
        ? await (
              definition.resolve as CommandInputResolver<
                  unknown,
                  unknown,
                  Context
              >
          )(result.value, ctx)
        : result.value;

    return [null, value];
};
