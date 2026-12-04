import type { Dirent } from "node:fs";
import { access, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { classifyCommandPath } from "../registries/parse-command-path.ts";
import { isModuleFilename } from "../util/discover-modules.ts";
import { CliError } from "./errors.ts";
import { resolveEventName } from "./events.ts";
import {
    type AddCommandRequest,
    type AddRequest,
    isValidChatInputName,
} from "./parse.ts";
import type { ProjectContext } from "./project.ts";
import {
    renderButtonTemplate,
    renderCommandTemplate,
    renderEventTemplate,
    renderModalTemplate,
    renderParentCommandTemplate,
    renderSelectMenuTemplate,
    renderSubcommandGroupTemplate,
} from "./templates.ts";

export type PlannedFile = {
    /** Path relative to the project root, using POSIX slashes for display. */
    readonly relativePath: string;
    readonly absolutePath: string;
    readonly content: string;
    readonly overwrite: boolean;
    readonly placeholders: readonly string[];
};

const moduleExtensionPattern = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const indexFilePattern = /^index\.(?:[cm]?[jt]s|[jt]sx)$/;
const parentFolderPattern = /^\[([^()[\]{}]+)\]$/;
const groupFolderPattern = /^\{([^()[\]{}]+)\}$/;
const maxCustomIdLength = 100;

const isMissing = (error: unknown) =>
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR");

const pathExists = async (target: string) => {
    try {
        await access(target);

        return true;
    } catch {
        return false;
    }
};

const readEntries = async (directory: string): Promise<Dirent[]> => {
    try {
        return await readdir(directory, { withFileTypes: true });
    } catch (error) {
        if (isMissing(error)) return [];

        throw error;
    }
};

const hasIndexModule = async (directory: string) => {
    const entries = await readEntries(directory);

    return entries.some(
        entry => entry.isFile() && indexFilePattern.test(entry.name),
    );
};

const findSameStemConflict = async (
    directory: string,
    stem: string,
    targetFilename: string,
) => {
    const entries = await readEntries(directory);

    for (const entry of entries) {
        if (!entry.isFile() || !isModuleFilename(entry.name)) continue;

        const entryStem = entry.name.replace(moduleExtensionPattern, "");

        if (entryStem === stem && entry.name !== targetFilename) {
            return entry.name;
        }
    }

    return undefined;
};

type CommandTreeScan = {
    readonly parentDirs: Map<string, string[]>;
    readonly standaloneByStem: Map<string, string[]>;
};

const scanCommandsTree = async (
    commandsDir: string,
): Promise<CommandTreeScan> => {
    const parentDirs = new Map<string, string[]>();
    const standaloneByStem = new Map<string, string[]>();

    const walk = async (
        absoluteDir: string,
        relativeDir: string,
        insideParent: boolean,
    ) => {
        const entries = await readEntries(absoluteDir);

        for (const entry of entries) {
            if (entry.name.startsWith(".") || entry.name === "node_modules") {
                continue;
            }

            const entryRelative = relativeDir
                ? `${relativeDir}/${entry.name}`
                : entry.name;
            const entryAbsolute = path.join(absoluteDir, entry.name);

            if (entry.isDirectory()) {
                const parentMatch = parentFolderPattern.exec(entry.name);

                if (parentMatch?.[1]) {
                    const existing = parentDirs.get(parentMatch[1]) ?? [];
                    existing.push(entryRelative);
                    parentDirs.set(parentMatch[1], existing);
                    await walk(entryAbsolute, entryRelative, true);
                    continue;
                }

                await walk(entryAbsolute, entryRelative, insideParent);
                continue;
            }

            if (
                !insideParent &&
                entry.isFile() &&
                isModuleFilename(entry.name)
            ) {
                const stem = entry.name.replace(moduleExtensionPattern, "");
                const existing = standaloneByStem.get(stem) ?? [];
                existing.push(entryRelative);
                standaloneByStem.set(stem, existing);
            }
        }
    };

    await walk(commandsDir, "", false);

    return { parentDirs, standaloneByStem };
};

const scanParentChildren = async (parentAbsoluteDir: string) => {
    const groupDirs = new Map<string, string[]>();
    const directSubcommandsByStem = new Map<string, string[]>();

    const walk = async (
        absoluteDir: string,
        relativeDir: string,
        insideGroup: boolean,
    ) => {
        const entries = await readEntries(absoluteDir);

        for (const entry of entries) {
            if (entry.name.startsWith(".") || entry.name === "node_modules") {
                continue;
            }

            const entryRelative = relativeDir
                ? `${relativeDir}/${entry.name}`
                : entry.name;
            const entryAbsolute = path.join(absoluteDir, entry.name);

            if (entry.isDirectory()) {
                const groupMatch = groupFolderPattern.exec(entry.name);

                if (groupMatch?.[1]) {
                    const existing = groupDirs.get(groupMatch[1]) ?? [];
                    existing.push(entryRelative);
                    groupDirs.set(groupMatch[1], existing);
                    await walk(entryAbsolute, entryRelative, true);
                    continue;
                }

                await walk(entryAbsolute, entryRelative, insideGroup);
                continue;
            }

            if (
                !insideGroup &&
                entry.isFile() &&
                isModuleFilename(entry.name)
            ) {
                const stem = entry.name.replace(moduleExtensionPattern, "");
                const existing = directSubcommandsByStem.get(stem) ?? [];
                existing.push(entryRelative);
                directSubcommandsByStem.set(stem, existing);
            }
        }
    };

    await walk(parentAbsoluteDir, "", false);

    return { groupDirs, directSubcommandsByStem };
};

const assertCommandClassification = (
    relativeToCommands: string,
    expectedKind: "command" | "parent" | "group" | "subcommand",
) => {
    let classification: ReturnType<typeof classifyCommandPath>;

    try {
        classification = classifyCommandPath(relativeToCommands);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        throw new CliError(
            `Generated command path "src/commands/${relativeToCommands}" is invalid: ${message}`,
        );
    }

    if (!classification || classification.kind !== expectedKind) {
        throw new CliError(
            `Generated command path "src/commands/${relativeToCommands}" did not classify as "${expectedKind}".`,
        );
    }
};

const checkTargetAvailability = async (
    root: string,
    absolutePath: string,
    relativePath: string,
    stem: string,
    force: boolean,
) => {
    const directory = path.dirname(absolutePath);
    const filename = path.basename(absolutePath);
    const sameStem = await findSameStemConflict(directory, stem, filename);

    if (sameStem) {
        const conflictRelative = path.posix.join(
            path.posix.dirname(relativePath),
            sameStem,
        );

        throw new CliError(
            `Cannot create "${relativePath}": sibling module "${conflictRelative}" already exists.`,
        );
    }

    const exists = await pathExists(absolutePath);

    if (exists && !force) {
        throw new CliError(
            `File "${relativePath}" already exists. Pass --force to overwrite it.`,
        );
    }

    if (exists && !path.resolve(absolutePath).startsWith(path.resolve(root))) {
        throw new CliError(`Refusing to overwrite outside project root.`);
    }

    return exists;
};

const deriveContextMenuFilename = (name: string, extension: string) => {
    const stem = name
        .toLowerCase()
        .replaceAll(/[\s.]+/g, "-")
        .replace(/^-+|-+$/g, "");

    if (
        !stem ||
        /[()[\]{}/\\]/.test(stem) ||
        !isModuleFilename(`${stem}.${extension}`)
    ) {
        throw new CliError(
            `Cannot derive a valid command filename from "${name}". Avoid brackets, path separators, or reserved names like "index".`,
        );
    }

    return stem;
};

const validateModuleStem = (stem: string, extension: string, label: string) => {
    if (
        !stem ||
        stem === "." ||
        stem === ".." ||
        /[/\\]/.test(stem) ||
        !isModuleFilename(`${stem}.${extension}`)
    ) {
        throw new CliError(
            `Invalid ${label} "${stem}". It must be a plain filename without path separators and cannot be "index", "*.test", "*.spec", or "*.d".`,
        );
    }
};

const planCommand = async (
    request: AddCommandRequest,
    project: ProjectContext,
): Promise<readonly PlannedFile[]> => {
    const commandsDir = path.join(project.root, "src", "commands");
    const scan = await scanCommandsTree(commandsDir);

    if (request.commandType !== "chat") {
        if (request.name.length < 1 || request.name.length > 32) {
            throw new CliError(
                "Context-menu command names must be between 1 and 32 characters.",
            );
        }

        const stem = deriveContextMenuFilename(request.name, project.extension);
        const relativeToCommands = request.category
            ? `(${request.category})/${stem}.${project.extension}`
            : `${stem}.${project.extension}`;

        assertCommandClassification(relativeToCommands, "command");

        const relativePath = `src/commands/${relativeToCommands}`;
        const absolutePath = path.join(project.root, relativePath);

        const overwrite = await checkTargetAvailability(
            project.root,
            absolutePath,
            relativePath,
            stem,
            request.force,
        );

        const rendered = renderCommandTemplate(
            request,
            [request.name],
            project.extension,
        );

        return [
            {
                relativePath,
                absolutePath,
                content: rendered.content,
                overwrite,
                placeholders: rendered.placeholders,
            },
        ];
    }

    const parts = request.name.split(".");

    if (parts.length > 3) {
        throw new CliError(
            `Invalid command name "${request.name}": chat-input commands support at most 3 dotted parts (parent.group.subcommand).`,
        );
    }

    for (const part of parts) {
        if (!isValidChatInputName(part)) {
            throw new CliError(
                `Invalid command name part "${part}" in "${request.name}". Chat-input names must be 1-32 lowercase characters matching Discord's command name rules.`,
            );
        }
    }

    // Standalone chat-input command
    if (parts.length === 1 && parts[0]) {
        const commandName = parts[0];
        const existingParents = scan.parentDirs.get(commandName);

        if (existingParents && existingParents.length > 0) {
            throw new CliError(
                `Cannot create standalone command "${commandName}": parent folder "src/commands/${existingParents[0]}" already exists.`,
            );
        }

        const relativeToCommands = request.category
            ? `(${request.category})/${commandName}.${project.extension}`
            : `${commandName}.${project.extension}`;

        assertCommandClassification(relativeToCommands, "command");

        // Categories don't change invocation names, so a same-named
        // standalone command in another category is a duplicate.
        const targetStem = relativeToCommands.replace(
            moduleExtensionPattern,
            "",
        );
        const otherStandalone = scan.standaloneByStem
            .get(commandName)
            ?.find(
                existing =>
                    existing.replace(moduleExtensionPattern, "") !== targetStem,
            );

        if (otherStandalone) {
            throw new CliError(
                `Cannot create standalone command "${commandName}": "src/commands/${otherStandalone}" already defines it.`,
            );
        }

        const relativePath = `src/commands/${relativeToCommands}`;
        const absolutePath = path.join(project.root, relativePath);

        const overwrite = await checkTargetAvailability(
            project.root,
            absolutePath,
            relativePath,
            commandName,
            request.force,
        );

        const rendered = renderCommandTemplate(
            request,
            parts,
            project.extension,
        );

        return [
            {
                relativePath,
                absolutePath,
                content: rendered.content,
                overwrite,
                placeholders: rendered.placeholders,
            },
        ];
    }

    const parentName = parts[0] ?? "";
    const existingStandalone = scan.standaloneByStem.get(parentName);

    if (existingStandalone && existingStandalone.length > 0) {
        throw new CliError(
            `Cannot create subcommand "${request.name}": standalone command "src/commands/${existingStandalone[0]}" already exists.`,
        );
    }

    const matchingParents = scan.parentDirs.get(parentName) ?? [];

    if (matchingParents.length > 1) {
        throw new CliError(
            `Multiple "[${parentName}]" parent folders exist under src/commands (${matchingParents.join(", ")}).`,
        );
    }

    let parentRelativeDir: string;

    if (matchingParents.length === 1 && matchingParents[0]) {
        parentRelativeDir = matchingParents[0];

        if (request.category !== undefined) {
            const segments = parentRelativeDir.split("/");
            const outer = segments.length > 1 ? segments[0] : undefined;
            const outerCategory = outer
                ? outer.startsWith("(") && outer.endsWith(")")
                    ? outer.slice(1, -1)
                    : outer
                : undefined;

            if (outerCategory !== request.category) {
                throw new CliError(
                    `--category "${request.category}" disagrees with existing parent folder "src/commands/${parentRelativeDir}".`,
                );
            }
        }
    } else {
        parentRelativeDir = request.category
            ? `(${request.category})/[${parentName}]`
            : `[${parentName}]`;
    }

    const parentAbsoluteDir = path.join(commandsDir, parentRelativeDir);
    const parentChildren = await scanParentChildren(parentAbsoluteDir);
    const planned: PlannedFile[] = [];

    if (!(await hasIndexModule(parentAbsoluteDir))) {
        const indexRelativeToCommands = `${parentRelativeDir}/index.${project.indexExtension}`;

        assertCommandClassification(indexRelativeToCommands, "parent");

        const renderedParent = renderParentCommandTemplate(
            parentName,
            project.indexExtension,
        );
        const indexRelativePath = `src/commands/${indexRelativeToCommands}`;

        planned.push({
            relativePath: indexRelativePath,
            absolutePath: path.join(project.root, indexRelativePath),
            content: renderedParent.content,
            overwrite: false,
            placeholders: renderedParent.placeholders,
        });
    }

    // 2-part subcommand: parent.subcommand
    if (parts.length === 2 && parts[1]) {
        const subName = parts[1];
        const conflictingGroups = parentChildren.groupDirs.get(subName);

        if (conflictingGroups && conflictingGroups.length > 0) {
            throw new CliError(
                `Cannot create subcommand "${request.name}": subcommand group folder "src/commands/${parentRelativeDir}/${conflictingGroups[0]}" already exists.`,
            );
        }

        const subRelativeToCommands = `${parentRelativeDir}/${subName}.${project.extension}`;

        assertCommandClassification(subRelativeToCommands, "subcommand");

        const relativePath = `src/commands/${subRelativeToCommands}`;
        const absolutePath = path.join(project.root, relativePath);

        const overwrite = await checkTargetAvailability(
            project.root,
            absolutePath,
            relativePath,
            subName,
            request.force,
        );

        const rendered = renderCommandTemplate(
            request,
            parts,
            project.extension,
        );

        planned.push({
            relativePath,
            absolutePath,
            content: rendered.content,
            overwrite,
            placeholders: rendered.placeholders,
        });

        return planned;
    }

    // 3-part subcommand: parent.group.subcommand
    const groupName = parts[1] ?? "";
    const subName = parts[2] ?? "";
    const conflictingDirect =
        parentChildren.directSubcommandsByStem.get(groupName);

    if (conflictingDirect && conflictingDirect.length > 0) {
        throw new CliError(
            `Cannot create subcommand group "${parentName}.${groupName}": direct subcommand "src/commands/${parentRelativeDir}/${conflictingDirect[0]}" already exists.`,
        );
    }

    const matchingGroups = parentChildren.groupDirs.get(groupName) ?? [];

    if (matchingGroups.length > 1) {
        throw new CliError(
            `Multiple "{${groupName}}" folders exist under "src/commands/${parentRelativeDir}" (${matchingGroups.join(", ")}).`,
        );
    }

    const groupRelativeInParent = matchingGroups[0] ?? `{${groupName}}`;
    const groupRelativeDir = `${parentRelativeDir}/${groupRelativeInParent}`;
    const groupAbsoluteDir = path.join(commandsDir, groupRelativeDir);

    if (!(await hasIndexModule(groupAbsoluteDir))) {
        const groupIndexRelativeToCommands = `${groupRelativeDir}/index.${project.indexExtension}`;

        assertCommandClassification(groupIndexRelativeToCommands, "group");

        const renderedGroup = renderSubcommandGroupTemplate(
            parentName,
            groupName,
            project.indexExtension,
        );
        const groupIndexPath = `src/commands/${groupIndexRelativeToCommands}`;

        planned.push({
            relativePath: groupIndexPath,
            absolutePath: path.join(project.root, groupIndexPath),
            content: renderedGroup.content,
            overwrite: false,
            placeholders: renderedGroup.placeholders,
        });
    }

    const subRelativeToCommands = `${groupRelativeDir}/${subName}.${project.extension}`;

    assertCommandClassification(subRelativeToCommands, "subcommand");

    const relativePath = `src/commands/${subRelativeToCommands}`;
    const absolutePath = path.join(project.root, relativePath);

    const overwrite = await checkTargetAvailability(
        project.root,
        absolutePath,
        relativePath,
        subName,
        request.force,
    );

    const rendered = renderCommandTemplate(request, parts, project.extension);

    planned.push({
        relativePath,
        absolutePath,
        content: rendered.content,
        overwrite,
        placeholders: rendered.placeholders,
    });

    return planned;
};

const planComponent = async (
    request: Extract<AddRequest, { kind: "button" | "select-menu" | "modal" }>,
    project: ProjectContext,
): Promise<readonly PlannedFile[]> => {
    if (request.name.length < 1 || request.name.length > maxCustomIdLength) {
        throw new CliError(
            `Custom ID "${request.name}" must be between 1 and ${maxCustomIdLength} characters.`,
        );
    }

    if (
        request.params !== undefined &&
        (request.name.includes(":") || request.name.includes("%"))
    ) {
        throw new CliError(
            `Params route "${request.name}" must not contain ":" or "%".`,
        );
    }

    const stem = request.file ?? request.name.replaceAll(".", "-");

    validateModuleStem(
        stem,
        project.extension,
        request.file !== undefined ? "--file" : "derived filename",
    );

    const folder =
        request.kind === "button"
            ? "buttons"
            : request.kind === "select-menu"
              ? "select-menus"
              : "modals";
    const relativePath = `src/${folder}/${stem}.${project.extension}`;
    const absolutePath = path.join(project.root, relativePath);
    const exists = await pathExists(absolutePath);

    if (exists && !request.force) {
        throw new CliError(
            `File "${relativePath}" already exists. Pass --force to overwrite it.`,
        );
    }

    const rendered =
        request.kind === "button"
            ? renderButtonTemplate(
                  request,
                  project.extension,
                  project.schemaLibrary,
              )
            : request.kind === "select-menu"
              ? renderSelectMenuTemplate(
                    request,
                    project.extension,
                    project.schemaLibrary,
                )
              : renderModalTemplate(
                    request,
                    project.extension,
                    project.schemaLibrary,
                );

    return [
        {
            relativePath,
            absolutePath,
            content: rendered.content,
            overwrite: exists,
            placeholders: rendered.placeholders,
        },
    ];
};

const planEvent = async (
    request: Extract<AddRequest, { kind: "event" }>,
    project: ProjectContext,
): Promise<readonly PlannedFile[]> => {
    const resolved = resolveEventName(request.event);
    const stem = request.file ?? resolved.value;

    validateModuleStem(stem, project.extension, "event filename");

    const priorityMatch = /^(\d+)-(.+)$/.exec(stem);

    if (priorityMatch && !Number.isSafeInteger(Number(priorityMatch[1]))) {
        throw new CliError(
            `Event filename priority in "${stem}" must be a safe nonnegative integer.`,
        );
    }

    const relativePath = `src/events/${resolved.value}/${stem}.${project.extension}`;
    const absolutePath = path.join(project.root, relativePath);
    const exists = await pathExists(absolutePath);

    if (exists && !request.force) {
        throw new CliError(
            `File "${relativePath}" already exists. Pass --force to overwrite it.`,
        );
    }

    const rendered = renderEventTemplate(request, resolved, project.extension);

    return [
        {
            relativePath,
            absolutePath,
            content: rendered.content,
            overwrite: exists,
            placeholders: rendered.placeholders,
        },
    ];
};

/** Validates all inputs and existing disk state, returning the files to write. */
export const planGeneration = async (
    request: AddRequest,
    project: ProjectContext,
): Promise<readonly PlannedFile[]> => {
    if (request.kind === "command") {
        return planCommand(request, project);
    }

    if (request.kind === "event") {
        return planEvent(request, project);
    }

    return planComponent(request, project);
};

/** Writes all planned files, rolling back newly created files/dirs on failure. */
export const writePlannedFiles = async (files: readonly PlannedFile[]) => {
    const createdFiles: string[] = [];
    const createdDirs: string[] = [];

    const ensureDirectory = async (directory: string) => {
        const missing: string[] = [];
        let current = directory;

        while (!(await pathExists(current))) {
            missing.push(current);
            const parent = path.dirname(current);
            if (parent === current) break;
            current = parent;
        }

        for (const dir of missing.reverse()) {
            await mkdir(dir);
            createdDirs.push(dir);
        }
    };

    try {
        for (const file of files) {
            await ensureDirectory(path.dirname(file.absolutePath));

            await writeFile(file.absolutePath, file.content, {
                encoding: "utf8",
                flag: file.overwrite ? "w" : "wx",
            });

            if (!file.overwrite) {
                createdFiles.push(file.absolutePath);
            }
        }
    } catch (error) {
        for (const file of createdFiles.reverse()) {
            await rm(file, { force: true }).catch(() => {});
        }

        for (const dir of createdDirs.reverse()) {
            await rm(dir, { recursive: false, force: false }).catch(() => {});
        }

        throw error;
    }
};
