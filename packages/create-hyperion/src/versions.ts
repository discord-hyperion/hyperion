import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type ScaffoldVersions = {
    readonly nodeEngine: string;
    readonly core: string;
    readonly jsx: string;
    readonly sqlite: string;
    readonly discordJs: string;
    readonly betterSqlite3: string;
    readonly tsx: string;
    readonly typescript: string;
    readonly typesNode: string;
};

type Manifest = {
    readonly version?: unknown;
    readonly engines?: Readonly<Record<string, unknown>>;
    readonly peerDependencies?: Readonly<Record<string, unknown>>;
    readonly devDependencies?: Readonly<Record<string, unknown>>;
};

const isMissing = (error: unknown) =>
    error instanceof Error &&
    "code" in error &&
    (error.code === "ENOENT" || error.code === "ENOTDIR");

const readJson = async <T>(filePath: string): Promise<T> =>
    JSON.parse(await readFile(filePath, "utf8")) as T;

const requireString = (value: unknown, label: string): string => {
    if (typeof value !== "string" || value.length === 0) {
        throw new Error(`Expected non-empty string for ${label}.`);
    }

    return value;
};

/** Reads the `create-hyperion` package version from its own manifest. */
export const loadCliVersion = async (): Promise<string> => {
    const manifestPath = fileURLToPath(
        new URL("../package.json", import.meta.url),
    );
    const manifest = await readJson<Manifest>(manifestPath);

    return requireString(manifest.version, "create-hyperion version");
};

/** Reads workspace dependency versions directly from the monorepo manifests. */
export const loadWorkspaceVersions = async (
    repoRoot: string,
): Promise<ScaffoldVersions> => {
    const [rootManifest, coreManifest, jsxManifest, sqliteManifest] =
        await Promise.all([
            readJson<Manifest>(path.join(repoRoot, "package.json")),
            readJson<Manifest>(
                path.join(repoRoot, "packages/core/package.json"),
            ),
            readJson<Manifest>(
                path.join(repoRoot, "packages/jsx/package.json"),
            ),
            readJson<Manifest>(
                path.join(repoRoot, "packages/sqlite/package.json"),
            ),
        ]);

    return {
        nodeEngine: requireString(
            coreManifest.engines?.node,
            "@hyperion-js/core engines.node",
        ),
        core: requireString(coreManifest.version, "@hyperion-js/core version"),
        jsx: requireString(jsxManifest.version, "@hyperion-js/jsx version"),
        sqlite: requireString(
            sqliteManifest.version,
            "@hyperion-js/sqlite version",
        ),
        discordJs: requireString(
            coreManifest.peerDependencies?.["discord.js"],
            "@hyperion-js/core peerDependencies.discord.js",
        ),
        betterSqlite3: requireString(
            sqliteManifest.peerDependencies?.["better-sqlite3"],
            "@hyperion-js/sqlite peerDependencies.better-sqlite3",
        ),
        tsx: requireString(rootManifest.devDependencies?.tsx, "root tsx"),
        typescript: requireString(
            rootManifest.devDependencies?.typescript,
            "root typescript",
        ),
        typesNode: requireString(
            rootManifest.devDependencies?.["@types/node"],
            "root @types/node",
        ),
    };
};

/**
 * Loads the dependency versions for generated projects.
 * Uses baked `dist/versions.json` when running from built output, and reads
 * workspace manifests directly when running from source.
 */
export const loadVersions = async (): Promise<ScaffoldVersions> => {
    const bakedPath = fileURLToPath(
        new URL("./versions.json", import.meta.url),
    );

    try {
        return await readJson<ScaffoldVersions>(bakedPath);
    } catch (error) {
        if (!isMissing(error)) {
            throw error;
        }
    }

    const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

    return loadWorkspaceVersions(repoRoot);
};
