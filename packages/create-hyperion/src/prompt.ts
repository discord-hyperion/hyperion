import { createInterface } from "node:readline/promises";
import type { Readable, Writable } from "node:stream";
import { CliError } from "./errors.ts";
import type {
    PartialScaffoldOptions,
    ProjectLanguage,
    ResolvedScaffoldOptions,
} from "./parse.ts";

export type PromptStreams = {
    readonly input: Readable;
    readonly output: Writable;
};

type Prompter = {
    readonly readLine: (question: string) => Promise<string>;
    readonly write: (message: string) => void;
};

const promptDirectory = async (prompter: Prompter): Promise<string> => {
    const answer = (
        await prompter.readLine("Project directory (my-bot): ")
    ).trim();

    return answer.length > 0 ? answer : "my-bot";
};

const promptLanguage = async (prompter: Prompter): Promise<ProjectLanguage> => {
    for (;;) {
        const answer = (
            await prompter.readLine(
                "Language (TypeScript/JavaScript) [TypeScript]: ",
            )
        )
            .trim()
            .toLowerCase();

        if (answer === "" || answer === "ts" || answer === "typescript") {
            return "ts";
        }

        if (answer === "js" || answer === "javascript") {
            return "js";
        }

        prompter.write(
            'Please answer "TypeScript" (ts) or "JavaScript" (js).\n',
        );
    }
};

const promptBoolean = async (
    prompter: Prompter,
    label: string,
    defaultValue: boolean,
): Promise<boolean> => {
    const hint = defaultValue ? "Y/n" : "y/N";

    for (;;) {
        const answer = (await prompter.readLine(`${label} (${hint}): `))
            .trim()
            .toLowerCase();

        if (answer === "") return defaultValue;
        if (answer === "y" || answer === "yes") return true;
        if (answer === "n" || answer === "no") return false;

        prompter.write('Please answer "y" or "n".\n');
    }
};

/** Prompts interactively for any scaffold options not provided on the command line. */
export const promptMissingOptions = async (
    partial: PartialScaffoldOptions,
    streams: PromptStreams,
): Promise<ResolvedScaffoldOptions> => {
    const rl = createInterface({
        input: streams.input,
        output: streams.output,
    });
    const iterator = rl[Symbol.asyncIterator]();
    let cancelled = false;
    let closed = false;
    const onClose = () => {
        closed = true;
    };
    const onSigint = () => {
        cancelled = true;
        streams.output.write("\n");
        rl.close();
    };
    const prompter: Prompter = {
        readLine: async question => {
            if (closed) {
                streams.output.write(question);
            } else {
                rl.setPrompt(question);
                rl.prompt();
            }

            const next = await iterator.next();

            if (next.done || cancelled) {
                throw new CliError("Cancelled.", 130);
            }

            return next.value;
        },
        write: message => {
            streams.output.write(message);
        },
    };

    rl.on("close", onClose);
    rl.on("SIGINT", onSigint);

    try {
        const directory =
            partial.directory ?? (await promptDirectory(prompter));
        const language = partial.language ?? (await promptLanguage(prompter));
        const jsx =
            partial.jsx ??
            (await promptBoolean(prompter, "Use @hyperion-js/jsx?", false));
        const sqlite =
            partial.sqlite ??
            (await promptBoolean(
                prompter,
                "Include @hyperion-js/sqlite?",
                false,
            ));
        const install =
            partial.install ??
            (await promptBoolean(prompter, "Install dependencies?", true));
        const git =
            partial.git ??
            (await promptBoolean(
                prompter,
                "Initialize a git repository?",
                true,
            ));

        return {
            directory,
            language,
            jsx,
            sqlite,
            packageManager: partial.packageManager,
            install,
            git,
        };
    } catch (error) {
        if (cancelled) {
            throw new CliError("Cancelled.", 130);
        }

        throw error;
    } finally {
        rl.off("close", onClose);
        rl.off("SIGINT", onSigint);
        rl.close();
    }
};

/** Applies defaults without prompting, failing if no target directory was provided. */
export const resolveNonInteractiveOptions = (
    partial: PartialScaffoldOptions,
): ResolvedScaffoldOptions => {
    if (!partial.directory) {
        throw new CliError(
            "Target directory is required when --yes is passed or stdin is not a TTY.",
        );
    }

    return {
        directory: partial.directory,
        language: partial.language ?? "ts",
        jsx: partial.jsx ?? false,
        sqlite: partial.sqlite ?? false,
        packageManager: partial.packageManager,
        install: partial.install ?? true,
        git: partial.git ?? true,
    };
};
