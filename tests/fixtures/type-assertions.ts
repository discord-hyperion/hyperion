/** True only when `A` and `B` are identical types; `any` equals only `any`. */
export type Equal<A, B> =
    (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
        ? true
        : false;

/**
 * Compiles only when `value` has exactly the `Expected` type. Unlike
 * `satisfies`, it fails when inference widens to `any` or to a supertype.
 * Type tests call it inside functions that never run.
 *
 * @example exactType<string>()(ctx.params[1].owner);
 */
export const exactType =
    <Expected>() =>
    <Actual>(
        _value: Actual,
        ..._mismatch: Equal<Actual, Expected> extends true
            ? []
            : [expected: Expected, actual: Actual]
    ) => {};
