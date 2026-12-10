import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    access,
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    rm,
    symlink,
    writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type CreateCliIo, runCreateCli } from "../src/index.ts";
import { detectPackageManager } from "../src/parse.ts";
import {
    type CommandResult,
    type CommandRunner,
    runInstall,
} from "../src/scaffold.ts";
import { toPackageName } from "../src/starter-files.ts";
import { loadCliVersion, loadWorkspaceVersions } from "../src/versions.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

const withTempDir = async (run: (dir: string) => Promise<void>) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "create-hyperion-test-"));

    try {
        await run(dir);
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
};

const createStreams = (inputLines?: readonly string[]) => {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    let out = "";
    let err = "";

    stdout.on("data", chunk => {
        out += String(chunk);
    });
    stderr.on("data", chunk => {
        err += String(chunk);
    });

    if (inputLines !== undefined) {
        stdin.end(inputLines.length > 0 ? `${inputLines.join("\n")}\n` : "");
    }

    return {
        stdin,
        stdout,
        stderr,
        getStdout: () => out,
        getStderr: () => err,
    };
};

const runCli = async (
    argv: readonly string[],
    options: Omit<CreateCliIo, "stdout" | "stderr" | "stdin"> & {
        readonly inputLines?: readonly string[];
    } = {},
) => {
    const { inputLines, ...rest } = options;
    const streams = createStreams(inputLines);

    const code = await runCreateCli(argv, {
        isTTY: false,
        ...rest,
        stdin: streams.stdin,
        stdout: streams.stdout,
        stderr: streams.stderr,
    });

    return {
        code,
        stdout: streams.getStdout(),
        stderr: streams.getStderr(),
    };
};

const exists = async (target: string) => {
    try {
        await access(target);

        return true;
    } catch {
        return false;
    }
};

const readJson = async <T>(filePath: string): Promise<T> =>
    JSON.parse(await readFile(filePath, "utf8")) as T;

describe("create-hyperion flags and helpers", () => {
    it("detects package manager from npm_config_user_agent", () => {
        assert.equal(detectPackageManager(undefined), "npm");
        assert.equal(
            detectPackageManager("pnpm/12.15.0 npm/? node/v24.17.0"),
            "pnpm",
        );
        assert.equal(
            detectPackageManager("yarn/4.5.0 npm/? node/v24.17.0"),
            "yarn",
        );
        assert.equal(
            detectPackageManager("bun/1.2.0 npm/? node/v24.17.0"),
            "bun",
        );
        assert.equal(detectPackageManager("npm/11.0.0 node/v24.17.0"), "npm");
        assert.equal(detectPackageManager("unknown-pm/1.0.0"), "npm");
    });

    it("slugifies directory basenames into valid npm package names", () => {
        assert.equal(toPackageName("my-bot"), "my-bot");
        assert.equal(toPackageName("MyBot"), "mybot");
        assert.equal(toPackageName("My Cool Bot!"), "my-cool-bot");
        assert.throws(() => toPackageName("---"), /valid npm package name/);
    });

    it("prints help and version cleanly", async () => {
        const help = await runCli(["--help"]);
        assert.equal(help.code, 0);
        assert.match(help.stdout, /Usage: create-hyperion/);
        assert.equal(help.stderr, "");

        const optionLines = help.stdout
            .split("\n")
            .filter(line => line.startsWith("  -"));
        const descriptionColumns = new Set(
            optionLines.map(line => {
                const match = line.match(/^ {2}\S+(?:, \S+| <\w+>)? {2,}/);
                assert.ok(match, line);

                return match[0].length;
            }),
        );

        assert.equal(descriptionColumns.size, 1);

        const version = await runCli(["-v"]);
        assert.equal(version.code, 0);
        assert.equal(version.stdout.trim(), await loadCliVersion());
    });

    it("rejects conflicting, unknown, and invalid flags", async () => {
        const cases: readonly (readonly [readonly string[], RegExp])[] = [
            [["my-bot", "--ts", "--js"], /--ts and --js/],
            [["my-bot", "--jsx", "--no-jsx"], /--jsx and --no-jsx/],
            [["my-bot", "--sqlite", "--no-sqlite"], /--sqlite and --no-sqlite/],
            [
                ["my-bot", "--install", "--no-install"],
                /--install and --no-install/,
            ],
            [["my-bot", "--git", "--no-git"], /--git and --no-git/],
            [["my-bot", "--pm", "deno"], /Invalid --pm/],
            [["my-bot", "--bogus"], /Unknown option/],
            [["one", "two"], /Unexpected extra argument/],
        ];

        for (const [argv, pattern] of cases) {
            const result = await runCli(argv);
            assert.equal(result.code, 1, argv.join(" "));
            assert.match(result.stderr, pattern, argv.join(" "));
        }
    });
});

describe("create-hyperion TTY and non-TTY modes", () => {
    it("errors when directory is missing in non-TTY or --yes mode", async () => {
        await withTempDir(async cwd => {
            const nonTty = await runCli(["--no-install", "--no-git"], {
                cwd,
                isTTY: false,
            });

            assert.equal(nonTty.code, 1);
            assert.match(nonTty.stderr, /Target directory is required/);

            const ttyYes = await runCli(["--yes", "--no-install", "--no-git"], {
                cwd,
                isTTY: true,
            });

            assert.equal(ttyYes.code, 1);
            assert.match(ttyYes.stderr, /Target directory is required/);
        });
    });

    it("prompts interactively for missing options in a TTY and skips flagged ones", async () => {
        await withTempDir(async cwd => {
            const commands: string[] = [];
            const runCommand: CommandRunner = async (command, args) => {
                commands.push(`${command} ${args.join(" ")}`.trim());

                return { code: 0 };
            };

            const result = await runCli([], {
                cwd,
                isTTY: true,
                env: { npm_config_user_agent: "pnpm/12.15.0" },
                inputLines: [
                    "interactive-bot",
                    "invalid-lang",
                    "js",
                    "maybe",
                    "y",
                    "y",
                    "n",
                    "n",
                ],
                runCommand,
            });

            assert.equal(result.code, 0, result.stderr);
            assert.match(result.stdout, /Please answer "TypeScript"/);
            assert.match(result.stdout, /Please answer "y" or "n"/);
            assert.deepEqual(commands, []);

            const botDir = path.join(cwd, "interactive-bot");

            const manifest = await readJson<{
                name: string;
                dependencies: Record<string, string>;
            }>(path.join(botDir, "package.json"));

            assert.equal(manifest.name, "interactive-bot");
            assert.ok(manifest.dependencies["@hyperion-js/jsx"]);
            assert.ok(manifest.dependencies["@hyperion-js/sqlite"]);
            assert.ok(manifest.dependencies.tsx);
            assert.equal(
                await exists(path.join(botDir, "tsconfig.json")),
                false,
            );
            assert.equal(
                await exists(path.join(botDir, "src/commands/ping.jsx")),
                true,
            );
            assert.equal(
                await readFile(
                    path.join(botDir, "pnpm-workspace.yaml"),
                    "utf8",
                ),
                "allowBuilds:\n  esbuild: true\n",
            );
        });
    });

    it("uses interactive defaults on empty lines and skips prompts covered by flags", async () => {
        await withTempDir(async cwd => {
            const result = await runCli(
                ["--ts", "--no-jsx", "--no-sqlite", "--no-install", "--no-git"],
                {
                    cwd,
                    isTTY: true,
                    inputLines: [""],
                },
            );

            assert.equal(result.code, 0, result.stderr);
            assert.doesNotMatch(result.stdout, /Use @hyperion-js\/jsx/);
            assert.equal(
                await exists(path.join(cwd, "my-bot/tsconfig.json")),
                true,
            );
        });
    });

    it("cancels cleanly on EOF without writing files", async () => {
        await withTempDir(async cwd => {
            const result = await runCli([], {
                cwd,
                isTTY: true,
                inputLines: [],
            });

            assert.equal(result.code, 130);
            assert.match(result.stderr, /Cancelled/);
            assert.deepEqual(await readdir(cwd), []);
        });
    });

    it("preserves the prompt across backspace edits in a TTY", async () => {
        await withTempDir(async cwd => {
            const stdin = new PassThrough();
            const stdout = Object.assign(new PassThrough(), { isTTY: true });
            const stderr = new PassThrough();
            let out = "";
            let err = "";
            let sent = false;

            stdout.on("data", chunk => {
                out += String(chunk);

                if (!sent && out.includes("Project directory (my-bot): ")) {
                    sent = true;
                    queueMicrotask(() => {
                        stdin.write("my-bo\x7ft\r");
                    });
                }
            });
            stderr.on("data", chunk => {
                err += String(chunk);
            });

            const code = await runCreateCli(
                ["--ts", "--no-jsx", "--no-sqlite", "--no-install", "--no-git"],
                {
                    cwd,
                    isTTY: true,
                    stdin,
                    stdout,
                    stderr,
                },
            );

            assert.equal(code, 0, err);
            assert.equal(
                await exists(path.join(cwd, "my-bt/package.json")),
                true,
            );
            assert.equal(out.includes("> "), false);
            assert.match(out, /Project directory \(my-bot\): my-b/);
        });
    });

    it("prints a newline before Error: Cancelled. on TTY Ctrl+C", async () => {
        await withTempDir(async cwd => {
            const stdin = new PassThrough();
            const stdout = Object.assign(new PassThrough(), { isTTY: true });
            const stderr = new PassThrough();
            let out = "";
            let err = "";
            let sent = false;

            stdout.on("data", chunk => {
                out += String(chunk);

                if (!sent && out.includes("Project directory (my-bot): ")) {
                    sent = true;
                    queueMicrotask(() => {
                        stdin.write("\x03");
                    });
                }
            });
            stderr.on("data", chunk => {
                err += String(chunk);
            });

            const code = await runCreateCli([], {
                cwd,
                isTTY: true,
                stdin,
                stdout,
                stderr,
            });

            assert.equal(code, 130);
            assert.equal(out.endsWith("\n"), true);
            assert.equal(err, "Error: Cancelled.\n");
            assert.deepEqual(await readdir(cwd), []);
        });
    });
});

describe("create-hyperion directory validation and rollback", () => {
    it("refuses a non-empty directory or file without modifying it", async () => {
        await withTempDir(async cwd => {
            const existingDir = path.join(cwd, "taken");
            await mkdir(existingDir);
            await writeFile(path.join(existingDir, "keep.txt"), "safe");

            const nonEmpty = await runCli(
                ["taken", "--yes", "--no-install", "--no-git"],
                { cwd },
            );

            assert.equal(nonEmpty.code, 1);
            assert.match(nonEmpty.stderr, /not empty/);
            assert.deepEqual(await readdir(existingDir), ["keep.txt"]);

            const filePath = path.join(cwd, "file-target");
            await writeFile(filePath, "hello");

            const notDir = await runCli(
                ["file-target", "--yes", "--no-install", "--no-git"],
                { cwd },
            );

            assert.equal(notDir.code, 1);
            assert.match(notDir.stderr, /not a directory/);

            let writeAttempted = false;

            const nestedUnderFile = await runCli(
                ["file-target/my-bot", "--yes", "--no-install", "--no-git"],
                {
                    cwd,
                    writeFile: async () => {
                        writeAttempted = true;
                    },
                },
            );

            assert.equal(nestedUnderFile.code, 1);
            assert.match(
                nestedUnderFile.stderr,
                /parent path is not a directory/,
            );
            assert.equal(writeAttempted, false);
            assert.equal(await readFile(filePath, "utf8"), "hello");
        });
    });

    it("allows scaffolding into an existing empty directory including '.'", async () => {
        await withTempDir(async cwd => {
            const projectDir = path.join(cwd, "My Cool Bot");
            await mkdir(projectDir);

            const result = await runCli(
                [".", "--yes", "--no-install", "--no-git"],
                { cwd: projectDir },
            );

            assert.equal(result.code, 0, result.stderr);

            const manifest = await readJson<{ name: string }>(
                path.join(projectDir, "package.json"),
            );
            assert.equal(manifest.name, "my-cool-bot");

            const indexSource = await readFile(
                path.join(projectDir, "index.ts"),
                "utf8",
            );

            assert.match(indexSource, /name: "My Cool Bot"/);
        });
    });

    it("rolls back newly created nested directories on pre-install write failure", async () => {
        await withTempDir(async cwd => {
            let writes = 0;

            const result = await runCli(
                ["nested/deep/my-bot", "--yes", "--no-install", "--no-git"],
                {
                    cwd,
                    writeFile: async (filePath, content) => {
                        writes += 1;

                        if (writes === 3) {
                            throw new Error("disk full");
                        }

                        await writeFile(filePath, content, "utf8");
                    },
                },
            );

            assert.equal(result.code, 1);
            assert.match(result.stderr, /disk full/);
            assert.equal(await exists(path.join(cwd, "nested")), false);
        });
    });

    it("rolls back created entries while preserving a pre-existing empty directory", async () => {
        await withTempDir(async cwd => {
            const target = path.join(cwd, "existing-empty");
            await mkdir(target);

            let writes = 0;

            const result = await runCli(
                ["existing-empty", "--yes", "--no-install", "--no-git"],
                {
                    cwd,
                    writeFile: async (filePath, content) => {
                        writes += 1;

                        if (writes === 3) {
                            throw new Error("write failure");
                        }

                        await writeFile(filePath, content, "utf8");
                    },
                },
            );

            assert.equal(result.code, 1);
            assert.equal(await exists(target), true);
            assert.deepEqual(await readdir(target), []);
        });
    });
});

describe("create-hyperion starter files, versions, and post-scaffold commands", () => {
    it("generates TypeScript project with exact workspace versions", async () => {
        await withTempDir(async cwd => {
            const expected = await loadWorkspaceVersions(repoRoot);

            const result = await runCli(
                [
                    "ts-bot",
                    "--yes",
                    "--jsx",
                    "--sqlite",
                    "--pm",
                    "pnpm",
                    "--no-install",
                    "--no-git",
                ],
                { cwd },
            );

            assert.equal(result.code, 0, result.stderr);

            const botDir = path.join(cwd, "ts-bot");

            const manifest = await readJson<{
                name: string;
                private: boolean;
                type: string;
                engines: { node: string };
                scripts: Record<string, string>;
                dependencies: Record<string, string>;
                devDependencies: Record<string, string>;
            }>(path.join(botDir, "package.json"));

            assert.equal(manifest.name, "ts-bot");
            assert.equal(manifest.private, true);
            assert.equal(manifest.type, "module");
            assert.equal(manifest.engines.node, expected.nodeEngine);
            assert.deepEqual(manifest.scripts, {
                start: "tsx --env-file-if-exists=.env index.ts",
                dev: "tsx watch --env-file-if-exists=.env index.ts",
                typecheck: "tsc --noEmit",
            });
            assert.deepEqual(manifest.dependencies, {
                "@hyperion-js/core": expected.core,
                "@hyperion-js/jsx": expected.jsx,
                "@hyperion-js/sqlite": expected.sqlite,
                "better-sqlite3": expected.betterSqlite3,
                "discord.js": expected.discordJs,
                tsx: expected.tsx,
            });
            assert.deepEqual(manifest.devDependencies, {
                "@types/node": expected.typesNode,
                typescript: expected.typescript,
            });

            const tsconfig = await readJson<{
                compilerOptions: Record<string, unknown>;
                include: string[];
            }>(path.join(botDir, "tsconfig.json"));

            assert.equal(tsconfig.compilerOptions.jsx, "react-jsx");
            assert.equal(
                tsconfig.compilerOptions.jsxImportSource,
                "@hyperion-js/jsx",
            );
            assert.equal(
                tsconfig.compilerOptions.exactOptionalPropertyTypes,
                undefined,
            );
            assert.deepEqual(tsconfig.include, [
                "index.ts",
                "src/**/*.ts",
                "src/**/*.tsx",
            ]);

            const gitignore = await readFile(
                path.join(botDir, ".gitignore"),
                "utf8",
            );

            assert.match(gitignore, /\*\.db/);
            assert.match(gitignore, /\*\.db-wal/);
            assert.match(gitignore, /!\.env\.example/);

            const readme = await readFile(
                path.join(botDir, "README.md"),
                "utf8",
            );

            assert.match(readme, /pnpm start/);
            assert.match(readme, /pnpm exec hyperion add/);

            const pnpmWorkspace = await readFile(
                path.join(botDir, "pnpm-workspace.yaml"),
                "utf8",
            );

            assert.equal(pnpmWorkspace, "allowBuilds:\n  esbuild: true\n");
        });
    });

    it("omits pnpm-workspace.yaml for non-pnpm or non-tsx projects", async () => {
        await withTempDir(async cwd => {
            const npmTs = await runCli(
                ["npm-ts", "--yes", "--pm", "npm", "--no-install", "--no-git"],
                { cwd },
            );

            assert.equal(npmTs.code, 0, npmTs.stderr);
            assert.equal(
                await exists(path.join(cwd, "npm-ts/pnpm-workspace.yaml")),
                false,
            );

            const pnpmPlainJs = await runCli(
                [
                    "pnpm-js",
                    "--js",
                    "--yes",
                    "--pm",
                    "pnpm",
                    "--no-install",
                    "--no-git",
                ],
                { cwd },
            );

            assert.equal(pnpmPlainJs.code, 0, pnpmPlainJs.stderr);
            assert.equal(
                await exists(path.join(cwd, "pnpm-js/pnpm-workspace.yaml")),
                false,
            );
        });
    });

    it("generates plain JavaScript project without tsx or tsconfig", async () => {
        await withTempDir(async cwd => {
            const expected = await loadWorkspaceVersions(repoRoot);

            const result = await runCli(
                ["js-bot", "--js", "--yes", "--no-install", "--no-git"],
                { cwd },
            );

            assert.equal(result.code, 0, result.stderr);

            const botDir = path.join(cwd, "js-bot");

            const manifest = await readJson<{
                scripts: Record<string, string>;
                dependencies: Record<string, string>;
                devDependencies?: Record<string, string>;
            }>(path.join(botDir, "package.json"));

            assert.deepEqual(manifest.scripts, {
                start: "node --env-file-if-exists=.env index.js",
                dev: "node --watch --env-file-if-exists=.env index.js",
            });
            assert.deepEqual(manifest.dependencies, {
                "@hyperion-js/core": expected.core,
                "discord.js": expected.discordJs,
            });
            assert.equal(manifest.devDependencies, undefined);
            assert.equal(
                await exists(path.join(botDir, "tsconfig.json")),
                false,
            );
            assert.equal(
                await exists(path.join(botDir, "src/commands/ping.js")),
                true,
            );
        });
    });

    it("handles install failures and git init warnings without deleting files", async () => {
        await withTempDir(async cwd => {
            const calls: { command: string; args: readonly string[] }[] = [];
            const missingGitError = Object.assign(
                new Error("spawn git ENOENT"),
                {
                    code: "ENOENT",
                },
            );
            const runner: CommandRunner = async (
                command,
                args,
            ): Promise<CommandResult> => {
                calls.push({ command, args });

                if (command === "git") {
                    return { code: null, error: missingGitError };
                }

                return { code: 1 };
            };

            const failedInstall = await runCli(
                ["fail-install", "--yes", "--pm", "npm"],
                { cwd, runCommand: runner },
            );

            assert.equal(failedInstall.code, 1);
            assert.match(failedInstall.stderr, /git was not found/);
            assert.match(
                failedInstall.stderr,
                /Dependency installation failed/,
            );
            assert.match(failedInstall.stderr, /npm install/);
            assert.equal(
                await exists(path.join(cwd, "fail-install/package.json")),
                true,
            );
            assert.equal(calls.length, 2);

            const warnOnly = await runCli(
                ["warn-git", "--yes", "--no-install"],
                {
                    cwd,
                    runCommand: async () => ({
                        code: null,
                        error: missingGitError,
                    }),
                },
            );

            assert.equal(warnOnly.code, 0);
            assert.match(warnOnly.stderr, /git was not found/);
            assert.match(warnOnly.stdout, /Next steps:/);
        });
    });

    it("resolves package manager install commands cleanly across platforms", async () => {
        const calls: { command: string; args: readonly string[] }[] = [];
        const runner: CommandRunner = async (command, args) => {
            calls.push({ command, args });

            return { code: 0 };
        };

        for (const pm of ["npm", "pnpm", "yarn", "bun"] as const) {
            await runInstall(pm, "/tmp/bot", runner, "win32");
        }

        for (const pm of ["npm", "pnpm", "yarn", "bun"] as const) {
            await runInstall(pm, "/tmp/bot", runner, "linux");
        }

        assert.deepEqual(calls, [
            { command: "npm.cmd", args: ["install"] },
            { command: "pnpm.cmd", args: ["install"] },
            { command: "yarn.cmd", args: [] },
            { command: "bun", args: ["install"] },
            { command: "npm", args: ["install"] },
            { command: "pnpm", args: ["install"] },
            { command: "yarn", args: [] },
            { command: "bun", args: ["install"] },
        ]);
    });
});

describe("create-hyperion generated project verification", () => {
    const linkWorkspacePackages = async (
        botDir: string,
        includeJsx: boolean,
    ) => {
        const nodeModulesDir = path.join(botDir, "node_modules");
        const scope = path.join(nodeModulesDir, "@hyperion-js");
        const typesScope = path.join(nodeModulesDir, "@types");

        await mkdir(scope, { recursive: true });
        await mkdir(typesScope, { recursive: true });

        await symlink(
            path.join(repoRoot, "packages/core"),
            path.join(scope, "core"),
            "dir",
        );

        if (includeJsx) {
            await symlink(
                path.join(repoRoot, "packages/jsx"),
                path.join(scope, "jsx"),
                "dir",
            );
        }

        await symlink(
            path.join(repoRoot, "node_modules/discord.js"),
            path.join(nodeModulesDir, "discord.js"),
            "dir",
        );

        await symlink(
            path.join(repoRoot, "node_modules/@types/node"),
            path.join(typesScope, "node"),
            "dir",
        );
    };

    it("type-checks generated TypeScript projects with and without --jsx", async () => {
        const tscBin = path.join(repoRoot, "node_modules/.bin/tsc");

        await withTempDir(async cwd => {
            for (const [name, flags, includeJsx] of [
                ["ts-plain", ["--yes", "--no-install", "--no-git"], false],
                [
                    "ts-jsx",
                    ["--yes", "--jsx", "--no-install", "--no-git"],
                    true,
                ],
            ] as const) {
                const result = await runCli([name, ...flags], { cwd });
                assert.equal(result.code, 0, result.stderr);

                const botDir = path.join(cwd, name);
                await linkWorkspacePackages(botDir, includeJsx);

                execFileSync(tscBin, ["--noEmit"], {
                    cwd: botDir,
                    stdio: "pipe",
                    timeout: 30_000,
                });
            }
        });
    });

    it("discovers and runs generated JavaScript handlers offline through core", async () => {
        const core = (await import(
            pathToFileURL(path.join(repoRoot, "packages/core/src/index.ts"))
                .href
        )) as {
            CommandRegistry: new () => {
                load: (directory: string) => Promise<void>;
                resolve: (name: string) =>
                    | {
                          run: (ctx: {
                              reply: (payload: unknown) => Promise<void>;
                          }) => Promise<void>;
                      }
                    | undefined;
            };
        };

        await withTempDir(async cwd => {
            for (const [name, flags, includeJsx] of [
                [
                    "js-plain",
                    ["--js", "--yes", "--no-install", "--no-git"],
                    false,
                ],
                [
                    "js-jsx",
                    ["--js", "--jsx", "--yes", "--no-install", "--no-git"],
                    true,
                ],
            ] as const) {
                const result = await runCli([name, ...flags], { cwd });
                assert.equal(result.code, 0, result.stderr);

                const botDir = path.join(cwd, name);
                await linkWorkspacePackages(botDir, includeJsx);

                const registry = new core.CommandRegistry();

                await registry.load(botDir);
                const ping = registry.resolve("ping");
                assert.ok(ping, `Expected ping command in ${name}`);

                const replies: unknown[] = [];

                await ping.run({
                    reply: async payload => {
                        replies.push(payload);
                    },
                });

                assert.equal(replies.length, 1);

                if (includeJsx) {
                    const payload = replies[0] as {
                        components?: readonly {
                            components?: readonly { content?: string }[];
                        }[];
                    };
                    assert.equal(
                        payload.components?.[0]?.components?.[0]?.content,
                        "Pong\\!",
                    );
                } else {
                    assert.equal(replies[0], "Pong!");
                }
            }
        });
    });
});
