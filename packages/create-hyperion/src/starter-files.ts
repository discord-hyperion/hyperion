import { CliError } from "./errors.ts";
import type {
    PackageManager,
    ProjectLanguage,
    ResolvedScaffoldOptions,
} from "./parse.ts";
import type { ScaffoldVersions } from "./versions.ts";

export type StarterFile = {
    readonly relativePath: string;
    readonly content: string;
};

export type PackageManagerCommands = {
    readonly install: string;
    readonly start: string;
    readonly dev: string;
    readonly typecheck: string;
    readonly exec: string;
};

const pmCommands: Readonly<Record<PackageManager, PackageManagerCommands>> = {
    npm: {
        install: "npm install",
        start: "npm start",
        dev: "npm run dev",
        typecheck: "npm run typecheck",
        exec: "npx",
    },
    pnpm: {
        install: "pnpm install",
        start: "pnpm start",
        dev: "pnpm dev",
        typecheck: "pnpm typecheck",
        exec: "pnpm exec",
    },
    yarn: {
        install: "yarn",
        start: "yarn start",
        dev: "yarn dev",
        typecheck: "yarn typecheck",
        exec: "yarn",
    },
    bun: {
        install: "bun install",
        start: "bun run start",
        dev: "bun run dev",
        typecheck: "bun run typecheck",
        exec: "bunx",
    },
};

/** Returns human-facing shell commands for the selected package manager. */
export const getPackageManagerCommands = (
    pm: PackageManager,
): PackageManagerCommands => pmCommands[pm];

/** Derives a valid lowercase npm package name from a directory basename. */
export const toPackageName = (raw: string): string => {
    const slug = raw
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^[._-]+/, "")
        .replace(/-+$/, "");

    if (!slug || slug.length > 214) {
        throw new CliError(
            `Could not derive a valid npm package name from directory "${raw}".`,
        );
    }

    return slug;
};

const sortRecord = (
    entries: Readonly<Record<string, string>>,
): Record<string, string> =>
    Object.fromEntries(
        Object.entries(entries).sort(([left], [right]) =>
            left.localeCompare(right),
        ),
    );

const renderPackageJson = (
    packageName: string,
    options: ResolvedScaffoldOptions,
    versions: ScaffoldVersions,
): string => {
    const entryFile = options.language === "ts" ? "index.ts" : "index.js";
    const usesTsx = options.language === "ts" || options.jsx;
    const scripts: Record<string, string> = usesTsx
        ? {
              start: `tsx --env-file-if-exists=.env ${entryFile}`,
              dev: `tsx watch --env-file-if-exists=.env ${entryFile}`,
          }
        : {
              start: `node --env-file-if-exists=.env ${entryFile}`,
              dev: `node --watch --env-file-if-exists=.env ${entryFile}`,
          };

    if (options.language === "ts") {
        scripts.typecheck = "tsc --noEmit";
    }

    const dependencies: Record<string, string> = {
        "@hyperion-js/core": versions.core,
        "discord.js": versions.discordJs,
    };

    if (usesTsx) {
        dependencies.tsx = versions.tsx;
    }

    if (options.jsx) {
        dependencies["@hyperion-js/jsx"] = versions.jsx;
    }

    if (options.sqlite) {
        dependencies["@hyperion-js/sqlite"] = versions.sqlite;
        dependencies["better-sqlite3"] = versions.betterSqlite3;
    }

    const manifest: Record<string, unknown> = {
        name: packageName,
        private: true,
        type: "module",
        engines: {
            node: versions.nodeEngine,
        },
        scripts,
        dependencies: sortRecord(dependencies),
    };

    if (options.language === "ts") {
        manifest.devDependencies = sortRecord({
            "@types/node": versions.typesNode,
            typescript: versions.typescript,
        });
    }

    return `${JSON.stringify(manifest, null, 4)}\n`;
};

const renderPnpmWorkspace = (): string =>
    ["allowBuilds:", "  esbuild: true", ""].join("\n");

const renderTsconfig = (jsx: boolean): string => {
    const compilerOptions: Record<string, unknown> = {
        target: "ES2022",
        lib: ["ES2022"],
        module: "NodeNext",
        moduleResolution: "NodeNext",
        types: ["node"],
        strict: true,
        verbatimModuleSyntax: true,
        isolatedModules: true,
        allowImportingTsExtensions: true,
        noEmit: true,
        skipLibCheck: true,
    };
    const include = ["index.ts", "src/**/*.ts"];

    if (jsx) {
        compilerOptions.jsx = "react-jsx";
        compilerOptions.jsxImportSource = "@hyperion-js/jsx";
        include.push("src/**/*.tsx");
    }

    return `${JSON.stringify({ compilerOptions, include }, null, 4)}\n`;
};

const renderIndexFile = (projectName: string): string =>
    [
        'import { HyperionClient } from "@hyperion-js/core";',
        "",
        "const token = process.env.DISCORD_TOKEN;",
        "const applicationId = process.env.DISCORD_APPLICATION_ID;",
        "const guildId = process.env.DISCORD_DEV_GUILD_ID;",
        "",
        "if (!token || !applicationId || !guildId) {",
        '    throw new Error("Missing bot configuration.");',
        "}",
        "",
        "const client = await HyperionClient.create({",
        `    name: ${JSON.stringify(projectName)},`,
        '    root: new URL("./", import.meta.url),',
        '    discord: { intents: ["Guilds"] },',
        "    commands: {",
        "        applicationId,",
        "        token,",
        "        guildIds: [guildId],",
        "    },",
        "});",
        "",
        "await client.login(token);",
        "",
    ].join("\n");

const renderPingFile = (language: ProjectLanguage, jsx: boolean): string => {
    if (!jsx) {
        return [
            'import { defineCommand } from "@hyperion-js/core";',
            "",
            "export default defineCommand({",
            "    data: {",
            '        name: "ping",',
            '        description: "Check whether the bot is responding.",',
            "    },",
            "    run: async ctx => {",
            '        await ctx.reply("Pong!");',
            "    },",
            "});",
            "",
        ].join("\n");
    }

    const pragma =
        language === "js"
            ? [
                  "/** @jsxRuntime automatic */",
                  "/** @jsxImportSource @hyperion-js/jsx */",
                  "",
              ]
            : [];

    return [
        ...pragma,
        'import { defineCommand } from "@hyperion-js/core";',
        'import { Container, renderMessage, TextDisplay } from "@hyperion-js/jsx";',
        "",
        "export default defineCommand({",
        "    data: {",
        '        name: "ping",',
        '        description: "Check whether the bot is responding.",',
        "    },",
        "    run: async ctx => {",
        "        await ctx.reply(",
        "            renderMessage(",
        "                <Container>",
        "                    <TextDisplay>Pong!</TextDisplay>",
        "                </Container>,",
        "            ),",
        "        );",
        "    },",
        "});",
        "",
    ].join("\n");
};

const renderEnvExample = (): string =>
    [
        "DISCORD_TOKEN=",
        "DISCORD_APPLICATION_ID=",
        "DISCORD_DEV_GUILD_ID=",
        "",
    ].join("\n");

const renderGitignore = (sqlite: boolean): string => {
    const lines = ["node_modules", ".env", ".env.*", "!.env.example"];

    if (sqlite) {
        lines.push("*.db", "*.db-wal", "*.db-shm");
    }

    return `${lines.join("\n")}\n`;
};

const renderReadme = (
    projectName: string,
    options: ResolvedScaffoldOptions,
): string => {
    const commands = getPackageManagerCommands(options.packageManager);
    const lines = [
        `# ${projectName}`,
        "",
        "A Discord bot built with [Hyperion](https://hyperion.favteo.com/).",
        "",
        "## Getting started",
        "",
        "1. Copy `.env.example` to `.env` and fill in your Discord bot token, application ID, and development server ID.",
        `2. Start the bot with \`${commands.start}\` (or \`${commands.dev}\` to restart on file changes).`,
    ];

    if (options.language === "ts") {
        lines.push(
            `3. Run \`${commands.typecheck}\` to type-check your handlers, and scaffold new ones with \`${commands.exec} hyperion add\` (see the [CLI guide](https://hyperion.favteo.com/cli/)).`,
        );
    } else {
        lines.push(
            `3. Scaffold new handlers with \`${commands.exec} hyperion add\` (see the [CLI guide](https://hyperion.favteo.com/cli/)).`,
        );
    }

    lines.push("");

    return lines.join("\n");
};

/** Plans every starter file for the requested project configuration. */
export const planStarterFiles = (
    projectName: string,
    packageName: string,
    options: ResolvedScaffoldOptions,
    versions: ScaffoldVersions,
): readonly StarterFile[] => {
    const indexPath = options.language === "ts" ? "index.ts" : "index.js";
    const usesTsx = options.language === "ts" || options.jsx;
    const pingExtension =
        options.language === "ts"
            ? options.jsx
                ? "tsx"
                : "ts"
            : options.jsx
              ? "jsx"
              : "js";
    const files: StarterFile[] = [
        {
            relativePath: "package.json",
            content: renderPackageJson(packageName, options, versions),
        },
    ];

    if (options.packageManager === "pnpm" && usesTsx) {
        files.push({
            relativePath: "pnpm-workspace.yaml",
            content: renderPnpmWorkspace(),
        });
    }

    if (options.language === "ts") {
        files.push({
            relativePath: "tsconfig.json",
            content: renderTsconfig(options.jsx),
        });
    }

    files.push(
        {
            relativePath: indexPath,
            content: renderIndexFile(projectName),
        },
        {
            relativePath: `src/commands/ping.${pingExtension}`,
            content: renderPingFile(options.language, options.jsx),
        },
        {
            relativePath: ".env.example",
            content: renderEnvExample(),
        },
        {
            relativePath: ".gitignore",
            content: renderGitignore(options.sqlite),
        },
        {
            relativePath: "README.md",
            content: renderReadme(projectName, options),
        },
    );

    return files;
};
