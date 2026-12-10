import { parseArgs } from "node:util";
import { CliError } from "./errors.ts";

export type ProjectLanguage = "ts" | "js";
export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

export type PartialScaffoldOptions = {
    readonly directory?: string;
    readonly language?: ProjectLanguage;
    readonly jsx?: boolean;
    readonly sqlite?: boolean;
    readonly packageManager: PackageManager;
    readonly install?: boolean;
    readonly git?: boolean;
    readonly yes: boolean;
};

export type ResolvedScaffoldOptions = {
    readonly directory: string;
    readonly language: ProjectLanguage;
    readonly jsx: boolean;
    readonly sqlite: boolean;
    readonly packageManager: PackageManager;
    readonly install: boolean;
    readonly git: boolean;
};

export type ParsedCreateAction =
    | { readonly action: "help"; readonly text: string }
    | { readonly action: "version" }
    | { readonly action: "create"; readonly options: PartialScaffoldOptions };

const packageManagers = new Set<string>(["npm", "pnpm", "yarn", "bun"]);

export const helpText = [
    "Usage: create-hyperion [directory] [options]",
    "",
    "Scaffold a new Hyperion Discord bot project.",
    "",
    "Options:",
    "  --ts                     Use TypeScript (default)",
    "  --js                     Use JavaScript",
    "  --jsx, --no-jsx          Include @hyperion-js/jsx",
    "  --sqlite, --no-sqlite    Include @hyperion-js/sqlite and better-sqlite3",
    "  --pm <manager>           Package manager: npm, pnpm, yarn, or bun",
    "  --install, --no-install  Install dependencies (default: install)",
    "  --git, --no-git          Initialize a git repository (default: git)",
    "  -y, --yes                Skip prompts and accept defaults",
    "  -h, --help               Show this help message",
    "  -v, --version            Show the package version",
    "",
].join("\n");

/** Detects the invoking package manager from `npm_config_user_agent`. */
export const detectPackageManager = (userAgent?: string): PackageManager => {
    if (!userAgent) return "npm";

    const firstToken = userAgent.trim().split(/\s+/)[0] ?? "";
    const name = firstToken.split("/")[0]?.toLowerCase();

    if (name && packageManagers.has(name)) {
        return name as PackageManager;
    }

    return "npm";
};

const parseBooleanPair = (
    positive: boolean | undefined,
    negative: boolean | undefined,
    positiveFlag: string,
    negativeFlag: string,
): boolean | undefined => {
    if (positive && negative) {
        throw new CliError(
            `Cannot pass both ${positiveFlag} and ${negativeFlag}.`,
        );
    }

    if (positive) return true;
    if (negative) return false;

    return undefined;
};

/** Parses CLI arguments for `create-hyperion`. */
export const parseCreateArgs = (
    argv: readonly string[],
    env: Readonly<Record<string, string | undefined>> = process.env,
): ParsedCreateAction => {
    let parsed: ReturnType<typeof parseArgs>;

    try {
        parsed = parseArgs({
            args: [...argv],
            strict: true,
            allowPositionals: true,
            options: {
                ts: { type: "boolean" },
                js: { type: "boolean" },
                jsx: { type: "boolean" },
                "no-jsx": { type: "boolean" },
                sqlite: { type: "boolean" },
                "no-sqlite": { type: "boolean" },
                pm: { type: "string" },
                install: { type: "boolean" },
                "no-install": { type: "boolean" },
                git: { type: "boolean" },
                "no-git": { type: "boolean" },
                yes: { type: "boolean", short: "y" },
                help: { type: "boolean", short: "h" },
                version: { type: "boolean", short: "v" },
            },
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        throw new CliError(message);
    }

    const values = parsed.values as {
        readonly ts?: boolean;
        readonly js?: boolean;
        readonly jsx?: boolean;
        readonly "no-jsx"?: boolean;
        readonly sqlite?: boolean;
        readonly "no-sqlite"?: boolean;
        readonly pm?: string;
        readonly install?: boolean;
        readonly "no-install"?: boolean;
        readonly git?: boolean;
        readonly "no-git"?: boolean;
        readonly yes?: boolean;
        readonly help?: boolean;
        readonly version?: boolean;
    };

    if (values.help) {
        return { action: "help", text: helpText };
    }

    if (values.version) {
        return { action: "version" };
    }

    if (parsed.positionals.length > 1) {
        throw new CliError(
            `Unexpected extra argument "${parsed.positionals[1]}". Pass at most one target directory.`,
        );
    }

    if (values.ts && values.js) {
        throw new CliError("Cannot pass both --ts and --js.");
    }

    const language: ProjectLanguage | undefined = values.ts
        ? "ts"
        : values.js
          ? "js"
          : undefined;
    const jsx = parseBooleanPair(
        values.jsx,
        values["no-jsx"],
        "--jsx",
        "--no-jsx",
    );
    const sqlite = parseBooleanPair(
        values.sqlite,
        values["no-sqlite"],
        "--sqlite",
        "--no-sqlite",
    );
    const install = parseBooleanPair(
        values.install,
        values["no-install"],
        "--install",
        "--no-install",
    );
    const git = parseBooleanPair(
        values.git,
        values["no-git"],
        "--git",
        "--no-git",
    );

    let packageManager: PackageManager;

    if (values.pm !== undefined) {
        if (!packageManagers.has(values.pm)) {
            throw new CliError(
                `Invalid --pm "${values.pm}". Expected one of: npm, pnpm, yarn, bun.`,
            );
        }

        packageManager = values.pm as PackageManager;
    } else {
        packageManager = detectPackageManager(env.npm_config_user_agent);
    }

    const rawDirectory = parsed.positionals[0];

    if (rawDirectory !== undefined && rawDirectory.trim().length === 0) {
        throw new CliError("Target directory must not be empty.");
    }

    return {
        action: "create",
        options: {
            ...(rawDirectory !== undefined ? { directory: rawDirectory } : {}),
            ...(language !== undefined ? { language } : {}),
            ...(jsx !== undefined ? { jsx } : {}),
            ...(sqlite !== undefined ? { sqlite } : {}),
            packageManager,
            ...(install !== undefined ? { install } : {}),
            ...(git !== undefined ? { git } : {}),
            yes: values.yes ?? false,
        },
    };
};
