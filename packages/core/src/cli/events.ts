import { Events } from "discord.js";
import { CliError } from "./errors.ts";

export type ResolvedEvent = {
    readonly value: string;
    readonly enumKey: string;
};

const eventEntries: readonly ResolvedEvent[] = Object.entries(Events).map(
    ([enumKey, value]) => ({ value, enumKey }),
);

const byValue = new Map<string, ResolvedEvent>(
    eventEntries.map(entry => [entry.value, entry]),
);

const byEnumKey = new Map<string, ResolvedEvent>(
    eventEntries.map(entry => [entry.enumKey, entry]),
);

const toCamelCase = (input: string) => {
    if (!/^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+$/.test(input)) {
        return undefined;
    }

    const parts = input.split(/[-_]/);

    return parts
        .map((part, index) => {
            const lower = part.toLowerCase();

            return index === 0
                ? lower
                : `${lower[0]?.toUpperCase() ?? ""}${lower.slice(1)}`;
        })
        .join("");
};

const levenshtein = (left: string, right: string) => {
    const rows = left.length + 1;
    const cols = right.length + 1;
    const previous = Array.from({ length: cols }, (_, index) => index);
    const current = new Array<number>(cols).fill(0);

    for (let i = 1; i < rows; i++) {
        current[0] = i;

        for (let j = 1; j < cols; j++) {
            const cost = left[i - 1] === right[j - 1] ? 0 : 1;
            const deletion = (previous[j] ?? 0) + 1;
            const insertion = (current[j - 1] ?? 0) + 1;
            const substitution = (previous[j - 1] ?? 0) + cost;

            current[j] = Math.min(deletion, insertion, substitution);
        }

        for (let j = 0; j < cols; j++) {
            previous[j] = current[j] ?? 0;
        }
    }

    return previous[cols - 1] ?? 0;
};

const normalizeForSuggestion = (value: string) =>
    value.toLowerCase().replaceAll(/[-_]/g, "");

const suggestEvents = (input: string) => {
    const target = normalizeForSuggestion(input);

    if (!target) return [];

    const scored = eventEntries
        .map(entry => {
            const candidate = entry.value.toLowerCase();
            const distance = levenshtein(target, candidate);
            const contains =
                candidate.includes(target) || target.includes(candidate);

            return { value: entry.value, distance, contains };
        })
        .filter(
            item =>
                item.contains ||
                item.distance <= Math.max(3, Math.ceil(target.length * 0.45)),
        )
        .sort(
            (left, right) =>
                Number(right.contains) - Number(left.contains) ||
                left.distance - right.distance ||
                left.value.localeCompare(right.value),
        );

    return scored.slice(0, 5).map(item => item.value);
};

/**
 * Resolves a CLI event argument (`messageCreate`, `MESSAGE_CREATE`, `message-create`,
 * or PascalCase enum name) to the canonical discord.js camelCase event value and
 * `Events.<Key>` member.
 */
export const resolveEventName = (input: string): ResolvedEvent => {
    const trimmed = input.trim();

    if (!trimmed) {
        throw new CliError("Event name must not be empty.");
    }

    const direct = byValue.get(trimmed);
    if (direct) return direct;

    const directKey = byEnumKey.get(trimmed);
    if (directKey) return directKey;

    if (/^[A-Z][A-Za-z0-9]*$/.test(trimmed)) {
        const lowerFirst = `${trimmed[0]?.toLowerCase() ?? ""}${trimmed.slice(1)}`;
        const fromPascal = byValue.get(lowerFirst);
        if (fromPascal) return fromPascal;

        const allLower = byValue.get(trimmed.toLowerCase());
        if (allLower) return allLower;
    }

    const camel = toCamelCase(trimmed);

    if (camel) {
        const fromValue = byValue.get(camel);
        if (fromValue) return fromValue;

        const pascal = `${camel[0]?.toUpperCase() ?? ""}${camel.slice(1)}`;
        const fromKey = byEnumKey.get(pascal);
        if (fromKey) return fromKey;
    }

    const suggestions = suggestEvents(trimmed);
    const hint =
        suggestions.length > 0
            ? ` Did you mean: ${suggestions.join(", ")}?`
            : "";

    throw new CliError(`Unknown Discord client event "${input}".${hint}`);
};
