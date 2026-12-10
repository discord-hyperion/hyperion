import path from "node:path";
import type { Readable, Writable } from "node:stream";
import { CliError } from "./errors.ts";
import { parseCreateArgs, type ResolvedScaffoldOptions } from "./parse.ts";
import {
    promptMissingOptions,
    resolveNonInteractiveOptions,
} from "./prompt.ts";
import {
    type CommandRunner,
    defaultCommandRunner,
    type FileWriter,
    runGitInit,
    runInstall,
    validateTargetDirectory,
    writeStarterFiles,
} from "./scaffold.ts";
import {
    getPackageManagerCommands,
    planStarterFiles,
    toPackageName,
} from "./starter-files.ts";
import { loadCliVersion, loadVersions } from "./versions.ts";

export type CreateCliIo = {
    readonly cwd?: string;
    readonly env?: Readonly<Record<string, string | undefined>>;
    readonly stdin?: Readable;
    readonly stdout?: Writable;
    readonly stderr?: Writable;
    readonly isTTY?: boolean;
    readonly runCommand?: CommandRunner;
    readonly writeFile?: FileWriter;
};

const isMissingBinary = (error: Error | undefined) =>
    error !== undefined &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT";

const formatNextSteps = (
    options: ResolvedScaffoldOptions,
    installed: boolean,
): string => {
    const commands = getPackageManagerCommands(options.packageManager);
    const lines = ["", "Next steps:"];

    if (options.directory !== ".") {
        lines.push(`  cd ${options.directory}`);
    }

    if (!installed) {
        lines.push(`  ${commands.install}`);
    }

    lines.push(
        "  cp .env.example .env   # then fill in your Discord bot credentials",
        `  ${commands.start}             # or "${commands.dev}" to watch for changes`,
        `  ${commands.exec} hyperion add command hello`,
        "",
    );

    return lines.join("\n");
};

/** Executes `create-hyperion` and returns the process exit code. */
export const runCreateCli = async (
    argv: readonly string[],
    io: CreateCliIo = {},
): Promise<number> => {
    const cwd = io.cwd ?? process.cwd();
    const env = io.env ?? process.env;
    const stdin = io.stdin ?? process.stdin;
    const stdout = io.stdout ?? process.stdout;
    const stderr = io.stderr ?? process.stderr;
    const isTTY = io.isTTY ?? Boolean(process.stdin.isTTY);
    const runCommand = io.runCommand ?? defaultCommandRunner;

    try {
        const parsed = parseCreateArgs(argv, env);

        if (parsed.action === "help") {
            stdout.write(parsed.text);

            return 0;
        }

        if (parsed.action === "version") {
            const version = await loadCliVersion();
            stdout.write(`${version}\n`);

            return 0;
        }

        const shouldPrompt = isTTY && !parsed.options.yes;

        const options = shouldPrompt
            ? await promptMissingOptions(parsed.options, {
                  input: stdin,
                  output: stdout,
              })
            : resolveNonInteractiveOptions(parsed.options);

        const targetDir = path.resolve(cwd, options.directory);
        const projectName = path.basename(targetDir);
        const packageName = toPackageName(projectName);

        const { existed } = await validateTargetDirectory(
            targetDir,
            options.directory,
        );

        const versions = await loadVersions();
        const files = planStarterFiles(
            projectName,
            packageName,
            options,
            versions,
        );

        await writeStarterFiles(targetDir, files, existed, io.writeFile);

        stdout.write(`Created ${options.directory}:\n`);

        for (const file of files) {
            stdout.write(`  ${file.relativePath}\n`);
        }

        if (options.git) {
            const gitResult = await runGitInit(targetDir, runCommand);

            if (gitResult.error || gitResult.code !== 0) {
                const detail = isMissingBinary(gitResult.error)
                    ? "git was not found on PATH; skipping git init."
                    : `git init failed (${gitResult.error?.message ?? `exit code ${gitResult.code ?? "unknown"}`}); skipping.`;
                stderr.write(`Warning: ${detail}\n`);
            }
        }

        let installed = false;

        if (options.install) {
            const installResult = await runInstall(
                options.packageManager,
                targetDir,
                runCommand,
            );

            if (installResult.error || installResult.code !== 0) {
                const commands = getPackageManagerCommands(
                    options.packageManager,
                );
                const detail =
                    installResult.error?.message ??
                    `exit code ${installResult.code ?? "unknown"}`;
                stderr.write(
                    `Error: Dependency installation failed (${detail}). Your starter files were kept in "${options.directory}". Run "${commands.install}" inside that directory to finish setup.\n`,
                );

                return 1;
            }

            installed = true;
        }

        stdout.write(formatNextSteps(options, installed));

        return 0;
    } catch (error) {
        if (error instanceof CliError) {
            stderr.write(`Error: ${error.message}\n`);

            return error.exitCode;
        }

        const message = error instanceof Error ? error.message : String(error);
        stderr.write(`Error: ${message}\n`);

        return 1;
    }
};
