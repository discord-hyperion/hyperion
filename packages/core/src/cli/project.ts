import { access, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { CliError } from "./errors.ts";
import type { AddRequest, SchemaLibrary } from "./parse.ts";

export type ProjectLanguage = "ts" | "js";
export type FileExtension = "ts" | "tsx" | "js" | "jsx";

export type PackageManifest = {
    readonly type?: unknown;
    readonly dependencies?: Readonly<Record<string, unknown>>;
    readonly devDependencies?: Readonly<Record<string, unknown>>;
};

export type ProjectContext = {
    readonly root: string;
    readonly language: ProjectLanguage;
    readonly extension: FileExtension;
    readonly indexExtension: "ts" | "js";
    readonly schemaLibrary?: SchemaLibrary;
};

const schemaLibraryNames: readonly SchemaLibrary[] = [
    "valibot",
    "zod",
    "arktype",
];

const isMissing = (error: unknown) =>
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR");

const readPackageManifest = async (
    directory: string,
): Promise<PackageManifest | undefined> => {
    const manifestPath = path.join(directory, "package.json");
    let raw: string;

    try {
        raw = await readFile(manifestPath, "utf8");
    } catch (error) {
        if (isMissing(error)) return undefined;

        throw error;
    }

    let parsed: unknown;

    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        throw new CliError(`Failed to parse "${manifestPath}": ${message}`);
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new CliError(`Expected a JSON object in "${manifestPath}".`);
    }

    return parsed as PackageManifest;
};

const hasDependency = (manifest: PackageManifest, name: string) =>
    Boolean(
        (manifest.dependencies && name in manifest.dependencies) ||
            (manifest.devDependencies && name in manifest.devDependencies),
    );

const fileExists = async (filePath: string) => {
    try {
        await access(filePath);

        return true;
    } catch {
        return false;
    }
};

const findProjectRoot = async (cwd: string, rootOverride?: string) => {
    if (rootOverride !== undefined) {
        const resolved = path.resolve(cwd, rootOverride);
        let info: Awaited<ReturnType<typeof stat>>;

        try {
            info = await stat(resolved);
        } catch (error) {
            if (isMissing(error)) {
                throw new CliError(
                    `Invalid --root "${rootOverride}": directory "${resolved}" does not exist.`,
                );
            }

            throw error;
        }

        if (!info.isDirectory()) {
            throw new CliError(
                `Invalid --root "${rootOverride}": "${resolved}" is not a directory.`,
            );
        }

        const manifest = await readPackageManifest(resolved);

        return { root: resolved, manifest };
    }

    let current = path.resolve(cwd);

    for (;;) {
        const manifest = await readPackageManifest(current);

        if (manifest && hasDependency(manifest, "@hyperion-js/core")) {
            return { root: current, manifest };
        }

        const parent = path.dirname(current);

        if (parent === current) {
            throw new CliError(
                'Could not find a project root containing a package.json with "@hyperion-js/core" in dependencies or devDependencies. Pass --root <dir> to specify one.',
            );
        }

        current = parent;
    }
};

const detectSchemaLibrary = (
    manifest: PackageManifest | undefined,
    override?: SchemaLibrary,
): SchemaLibrary => {
    if (override !== undefined) return override;

    const detected = manifest
        ? schemaLibraryNames.filter(name => hasDependency(manifest, name))
        : [];

    if (detected.length === 1 && detected[0]) {
        return detected[0];
    }

    if (detected.length > 1) {
        throw new CliError(
            `Multiple Standard Schema libraries found in package.json (${detected.join(", ")}). Pass --schema <valibot|zod|arktype> to choose one.`,
        );
    }

    throw new CliError(
        "Using --params requires a Standard Schema library (valibot, zod, or arktype). Install one in package.json or pass --schema <valibot|zod|arktype>.",
    );
};

/** Resolves the project root, target language, file extension, and schema library. */
export const resolveProjectContext = async (
    cwd: string,
    request: AddRequest,
): Promise<ProjectContext> => {
    const { root, manifest } = await findProjectRoot(cwd, request.root);
    const hasTsconfig = await fileExists(path.join(root, "tsconfig.json"));
    const language: ProjectLanguage =
        request.languageOverride ?? (hasTsconfig ? "ts" : "js");

    if (language === "js") {
        const manifestPath = path.join(root, "package.json");

        if (!manifest) {
            throw new CliError(
                `JavaScript projects require "type": "module" in package.json. Create "${manifestPath}" with { "type": "module" } and try again.`,
            );
        }

        if (manifest.type !== "module") {
            throw new CliError(
                `JavaScript projects require "type": "module" in package.json. Add "type": "module" to "${manifestPath}" and try again.`,
            );
        }
    }

    const extension: FileExtension =
        language === "ts"
            ? request.jsx
                ? "tsx"
                : "ts"
            : request.jsx
              ? "jsx"
              : "js";
    const indexExtension: "ts" | "js" = language === "ts" ? "ts" : "js";
    const needsSchema =
        (request.kind === "button" ||
            request.kind === "select-menu" ||
            request.kind === "modal") &&
        request.params !== undefined;
    const schemaLibrary = needsSchema
        ? detectSchemaLibrary(manifest, request.schema)
        : undefined;

    return {
        root,
        language,
        extension,
        indexExtension,
        ...(schemaLibrary !== undefined ? { schemaLibrary } : {}),
    };
};
