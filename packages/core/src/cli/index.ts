import { CliError } from "./errors.ts";
import { parseCliArgs } from "./parse.ts";
import { type PlannedFile, planGeneration, writePlannedFiles } from "./plan.ts";
import { resolveProjectContext } from "./project.ts";

export type CliIo = {
    readonly cwd?: string;
    readonly stdout?: (chunk: string) => void;
    readonly stderr?: (chunk: string) => void;
};

const formatReport = (files: readonly PlannedFile[], dryRun: boolean) => {
    const lines: string[] = [dryRun ? "Would create:" : "Created:"];

    for (const file of files) {
        lines.push(`  ${file.relativePath}`);
    }

    const placeholders = files.flatMap(file =>
        file.placeholders.map(item => `  - ${file.relativePath}: ${item}`),
    );

    if (placeholders.length > 0) {
        lines.push("", "Placeholders to fill in:", ...placeholders);
    }

    if (dryRun) {
        for (const file of files) {
            lines.push(
                "",
                `--- ${file.relativePath} ---`,
                file.content.trimEnd(),
            );
        }
    }

    return `${lines.join("\n")}\n`;
};

/** Executes the Hyperion CLI and returns the exit code. */
export const runCli = async (
    argv: readonly string[],
    io: CliIo = {},
): Promise<number> => {
    const cwd = io.cwd ?? process.cwd();
    const stdout = io.stdout ?? (chunk => process.stdout.write(chunk));
    const stderr = io.stderr ?? (chunk => process.stderr.write(chunk));

    try {
        const parsed = parseCliArgs(argv);

        if (parsed.action === "help") {
            stdout(parsed.text);

            return 0;
        }

        const project = await resolveProjectContext(cwd, parsed.request);
        const files = await planGeneration(parsed.request, project);

        if (!parsed.request.dryRun) {
            await writePlannedFiles(files);
        }

        stdout(formatReport(files, parsed.request.dryRun));

        return 0;
    } catch (error) {
        if (error instanceof CliError) {
            stderr(`Error: ${error.message}\n`);

            return error.exitCode;
        }

        const message = error instanceof Error ? error.message : String(error);
        stderr(`Error: ${message}\n`);

        return 1;
    }
};
