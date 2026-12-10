import { spawn } from "node:child_process";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { CliError } from "./errors.ts";
import type { PackageManager } from "./parse.ts";
import type { StarterFile } from "./starter-files.ts";

export type CommandResult = {
    readonly code: number | null;
    readonly error?: Error;
};

export type CommandRunner = (
    command: string,
    args: readonly string[],
    cwd: string,
) => Promise<CommandResult>;

export type FileWriter = (filePath: string, content: string) => Promise<void>;

const getErrorCode = (error: unknown): string | undefined =>
    error instanceof Error && "code" in error && typeof error.code === "string"
        ? error.code
        : undefined;

const isMissing = (error: unknown) => getErrorCode(error) === "ENOENT";

/** Validates that the target directory does not exist yet or is an empty directory. */
export const validateTargetDirectory = async (
    targetDir: string,
    displayDirectory: string,
): Promise<{ readonly existed: boolean }> => {
    let info: Awaited<ReturnType<typeof stat>>;

    try {
        info = await stat(targetDir);
    } catch (error) {
        const code = getErrorCode(error);

        if (code === "ENOENT") {
            return { existed: false };
        }

        if (code === "ENOTDIR") {
            throw new CliError(
                `Cannot create "${displayDirectory}" because a parent path is not a directory.`,
            );
        }

        throw error;
    }

    if (!info.isDirectory()) {
        throw new CliError(
            `Target path "${displayDirectory}" exists and is not a directory.`,
        );
    }

    const entries = await readdir(targetDir);

    if (entries.length > 0) {
        throw new CliError(
            `Target directory "${displayDirectory}" is not empty.`,
        );
    }

    return { existed: true };
};

/** Finds the highest non-existent directory ancestor that creating `targetDir` will create. */
const findFirstMissingAncestor = async (targetDir: string): Promise<string> => {
    let current = targetDir;

    for (;;) {
        const parent = path.dirname(current);

        if (parent === current) return current;

        try {
            await stat(parent);

            return current;
        } catch (error) {
            if (!isMissing(error)) {
                throw error;
            }

            current = parent;
        }
    }
};

/**
 * Writes every starter file, rolling back only paths created by this run if
 * any directory creation or file write fails.
 */
export const writeStarterFiles = async (
    targetDir: string,
    files: readonly StarterFile[],
    existed: boolean,
    writeFileFn: FileWriter = (filePath, content) =>
        writeFile(filePath, content, "utf8"),
): Promise<void> => {
    const createdRoot = existed
        ? undefined
        : await findFirstMissingAncestor(targetDir);
    const createdTopLevelEntries = new Set<string>();

    try {
        if (!existed) {
            await mkdir(targetDir, { recursive: true });
        }

        for (const file of files) {
            const fullPath = path.join(targetDir, file.relativePath);
            const firstSegment = file.relativePath.split("/")[0];

            if (existed && firstSegment) {
                createdTopLevelEntries.add(path.join(targetDir, firstSegment));
            }

            await mkdir(path.dirname(fullPath), { recursive: true });
            await writeFileFn(fullPath, file.content);
        }
    } catch (error) {
        if (createdRoot) {
            await rm(createdRoot, { recursive: true, force: true });
        } else {
            for (const entryPath of createdTopLevelEntries) {
                await rm(entryPath, { recursive: true, force: true });
            }
        }

        throw error;
    }
};

/** Spawns a subprocess inheriting stdio and resolves with its exit status or spawn error. */
export const defaultCommandRunner: CommandRunner = (command, args, cwd) =>
    new Promise(resolve => {
        const child = spawn(command, [...args], {
            cwd,
            stdio: "inherit",
        });

        child.once("error", error => {
            resolve({ code: null, error });
        });

        child.once("close", code => {
            resolve({ code });
        });
    });

/** Resolves the executable name for a package manager on the given platform. */
export const resolvePackageManagerCommand = (
    pm: PackageManager,
    platform: NodeJS.Platform = process.platform,
): string => (platform === "win32" && pm !== "bun" ? `${pm}.cmd` : pm);

/** Runs the chosen package manager's install command in `targetDir`. */
export const runInstall = async (
    pm: PackageManager,
    targetDir: string,
    runner: CommandRunner = defaultCommandRunner,
    platform: NodeJS.Platform = process.platform,
): Promise<CommandResult> => {
    const command = resolvePackageManagerCommand(pm, platform);
    const args = pm === "yarn" ? [] : ["install"];

    return runner(command, args, targetDir);
};

/** Runs `git init` in `targetDir`. */
export const runGitInit = async (
    targetDir: string,
    runner: CommandRunner = defaultCommandRunner,
): Promise<CommandResult> => runner("git", ["init"], targetDir);
