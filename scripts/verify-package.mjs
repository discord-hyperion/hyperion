import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    cp,
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    realpath,
    rm,
    writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const options = process.argv.slice(2);
assert.ok(
    options.length === 0 ||
        (options.length === 2 && options[0] === "--pack-destination"),
    "Usage: verify-package.mjs [--pack-destination directory]",
);
const destination = options.length ? path.resolve(options[1]) : undefined;
const root = fileURLToPath(new URL("../", import.meta.url));
const workspace = JSON.parse(
    await readFile(path.join(root, "package.json"), "utf8"),
);
// Match Node's canonical module paths when the platform aliases its temp directory.
const temporary = await realpath(
    await mkdtemp(path.join(os.tmpdir(), "hyperion-package-")),
);

const packages = await Promise.all(
    ["jsx", "core", "sqlite", "create-hyperion"].map(async name => ({
        name,
        directory: path.join(root, "packages", name),
        manifest: JSON.parse(
            await readFile(
                path.join(root, "packages", name, "package.json"),
                "utf8",
            ),
        ),
    })),
);

const assertScaffoldedProject = async (botDir, expectedPackages) => {
    const coreManifest = expectedPackages.find(
        pkg => pkg.name === "core",
    ).manifest;
    const jsxManifest = expectedPackages.find(
        pkg => pkg.name === "jsx",
    ).manifest;
    const sqliteManifest = expectedPackages.find(
        pkg => pkg.name === "sqlite",
    ).manifest;
    const generated = JSON.parse(
        await readFile(path.join(botDir, "package.json"), "utf8"),
    );

    assert.equal(generated.name, "my-bot");
    assert.equal(generated.private, true);
    assert.equal(generated.type, "module");
    assert.equal(generated.engines.node, coreManifest.engines.node);
    assert.deepEqual(generated.dependencies, {
        "@hyperion-js/core": coreManifest.version,
        "@hyperion-js/jsx": jsxManifest.version,
        "@hyperion-js/sqlite": sqliteManifest.version,
        "better-sqlite3": sqliteManifest.peerDependencies["better-sqlite3"],
        "discord.js": coreManifest.peerDependencies["discord.js"],
        tsx: workspace.devDependencies.tsx,
    });
    assert.deepEqual(generated.devDependencies, {
        "@types/node": workspace.devDependencies["@types/node"],
        typescript: workspace.devDependencies.typescript,
    });

    for (const file of [
        "pnpm-workspace.yaml",
        "tsconfig.json",
        "index.ts",
        "src/commands/ping.tsx",
        ".env.example",
        ".gitignore",
        "README.md",
    ]) {
        await readFile(path.join(botDir, file), "utf8");
    }

    assert.equal(
        await readFile(path.join(botDir, "pnpm-workspace.yaml"), "utf8"),
        "allowBuilds:\n  esbuild: true\n",
    );
};

const scaffoldArgs = [
    "my-bot",
    "--yes",
    "--jsx",
    "--sqlite",
    "--pm",
    "pnpm",
    "--no-install",
    "--no-git",
];

const verifyCreateHyperion = async (label, command, baseArgs = []) => {
    const scaffoldRoot = path.join(temporary, label);
    await mkdir(scaffoldRoot);
    run(command, [...baseArgs, ...scaffoldArgs], scaffoldRoot);

    const botDir = path.join(scaffoldRoot, "my-bot");
    await assertScaffoldedProject(botDir, packages);

    return botDir;
};

const fixtures = {
    jsx: "jsx-consumer",
    core: "package-consumer",
    sqlite: "sqlite-consumer",
};
// The file each consumer runs with tsx, from source and then packed.
const runs = {
    jsx: ["consumer.tsx", "consumer.tsx"],
    core: ["jsx-integration.tsx", "consumer.ts"],
    sqlite: ["consumer.ts", "consumer.ts"],
};
const sources = [];
const run = (command, args, cwd) =>
    execFileSync(command, args, { cwd, stdio: "inherit", timeout: 120_000 });
const configure = async (directory, name) => {
    await cp(path.join(root, "scripts/fixtures", fixtures[name]), directory, {
        recursive: true,
    });

    await writeFile(
        path.join(directory, "tsconfig.json"),
        JSON.stringify({
            compilerOptions: {
                target: "ES2022",
                module: "NodeNext",
                moduleResolution: "NodeNext",
                strict: true,
                skipLibCheck: true,
                noEmit: true,
                types: ["node"],
                allowImportingTsExtensions: true,
                exactOptionalPropertyTypes: true,
                noUncheckedIndexedAccess: true,
                verbatimModuleSyntax: true,
                allowJs: true,
                jsx: "react-jsx",
                jsxImportSource: "@hyperion-js/jsx",
            },
            include: [
                "consumer.ts",
                "consumer.tsx",
                "jsx-integration.tsx",
                "jsx-handlers/**/*.tsx",
                "jsx-handlers/**/*.jsx",
            ],
        }),
    );
};
const types = (directory, cwd = directory) =>
    run(
        "pnpm",
        [
            "exec",
            "tsc",
            "--noEmit",
            "-p",
            path.join(directory, "tsconfig.json"),
        ],
        cwd,
    );
const tsx = (directory, filename, cwd = directory) =>
    run(
        "pnpm",
        [
            "exec",
            "tsx",
            "--tsconfig",
            path.join(directory, "tsconfig.json"),
            path.join(directory, filename),
        ],
        cwd,
    );

try {
    for (const item of packages) {
        await rm(path.join(item.directory, "dist"), {
            recursive: true,
            force: true,
        });
    }

    for (const item of packages) {
        if (item.name === "create-hyperion") {
            await verifyCreateHyperion(
                "create-hyperion-source",
                process.execPath,
                [
                    path.join(
                        item.directory,
                        item.manifest.bin["create-hyperion"],
                    ),
                ],
            );

            console.log(
                `PASS ${item.manifest.name} source consumption without dist or path aliases`,
            );
            continue;
        }

        // Core's integration consumer uses the bot's explicit dependencies; JSX and SQLite use only themselves.
        const home =
            item.name === "core"
                ? path.join(root, "apps/dev-bot")
                : item.directory;
        const source = await mkdtemp(path.join(home, ".consumer-"));
        sources.push(source);
        await configure(source, item.name);
        types(source, home);
        run(
            process.execPath,
            ["--import", "tsx", path.join(source, "smoke.mjs")],
            home,
        );
        tsx(source, runs[item.name][0], home);

        if (item.name === "core") {
            const output = execFileSync(
                process.execPath,
                [
                    path.join(item.directory, item.manifest.bin.hyperion),
                    "add",
                    "command",
                    "ping",
                    "--dry-run",
                    "--force",
                ],
                { cwd: home, encoding: "utf8", timeout: 30_000 },
            );

            assert.match(output, /src\/commands\/ping\.ts/);
            assert.match(output, /defineCommand/);
        }

        console.log(
            `PASS ${item.manifest.name} source consumption without dist or path aliases`,
        );
    }

    for (const item of packages) {
        const packed = path.join(temporary, item.name);
        await mkdir(packed);
        run("pnpm", ["pack", "--pack-destination", packed], item.directory);
        const archives = (await readdir(packed)).filter(name =>
            name.endsWith(".tgz"),
        );
        assert.equal(archives.length, 1);
        item.archive = path.join(packed, archives[0]);
        const entries = execFileSync("tar", ["-tzf", item.archive], {
            encoding: "utf8",
        })
            .trim()
            .split("\n");

        const allowedEntry =
            item.name === "create-hyperion"
                ? /^package\/(?:package\.json|README\.md|LICENSE|dist\/(?:.*\.js|versions\.json)?)$/
                : /^package\/(?:package\.json|README\.md|LICENSE|dist\/(?:.*\.(?:js|d\.ts))?)$/;

        for (const entry of entries) {
            assert.ok(!entry.split("/").includes(".."), entry);
            assert.match(entry, allowedEntry, entry);
        }

        const packedManifest = JSON.parse(
            execFileSync(
                "tar",
                ["-xOzf", item.archive, "package/package.json"],
                { encoding: "utf8" },
            ),
        );
        assert.deepEqual(
            packedManifest.exports,
            item.manifest.publishConfig.exports,
        );

        if (item.manifest.publishConfig.bin) {
            assert.deepEqual(
                packedManifest.bin,
                item.manifest.publishConfig.bin,
            );

            for (const target of Object.values(packedManifest.bin)) {
                assert.ok(
                    entries.includes(`package/${target.replace(/^\.\//, "")}`),
                    target,
                );
            }
        }

        if (packedManifest.exports) {
            for (const target of Object.values(packedManifest.exports)) {
                for (const required of [target.types, target.import]) {
                    assert.ok(
                        entries.includes(
                            `package/${required.replace(/^\.\//, "")}`,
                        ),
                        required,
                    );
                }
            }
        }

        if (item.name === "create-hyperion") {
            assert.ok(entries.includes("package/dist/versions.json"));
        }

        assert.ok(entries.includes("package/README.md"));
        assert.ok(entries.includes("package/LICENSE"));
    }

    for (const item of packages) {
        if (item.name === "create-hyperion") {
            const consumer = path.join(temporary, "create-hyperion-consumer");
            await mkdir(consumer);

            await writeFile(
                path.join(consumer, "package.json"),
                JSON.stringify({
                    name: "hyperion-create-consumer",
                    private: true,
                    type: "module",
                    packageManager: workspace.packageManager,
                    dependencies: {
                        "create-hyperion": `file:${item.archive}`,
                    },
                }),
            );

            const pnpm = args =>
                execFileSync("pnpm", args, {
                    cwd: consumer,
                    stdio: "inherit",
                    timeout: 120_000,
                    env: {
                        ...process.env,
                        XDG_CACHE_HOME: path.join(temporary, "cache"),
                    },
                });
            pnpm(["install", "--ignore-scripts"]);

            await rm(path.join(consumer, "node_modules"), {
                recursive: true,
                force: true,
            });

            pnpm([
                "install",
                "--offline",
                "--frozen-lockfile",
                "--ignore-scripts",
            ]);

            const binName =
                process.platform === "win32"
                    ? "create-hyperion.cmd"
                    : "create-hyperion";

            const botDir = await verifyCreateHyperion(
                "create-hyperion-packed",
                path.join(consumer, "node_modules/.bin", binName),
            );

            // Prove pnpm install succeeds on pnpm v12 with build scripts enabled (esbuild)
            // using the freshly packed workspace tarballs in place of unpublished registry versions.
            const botManifestPath = path.join(botDir, "package.json");
            const botManifest = JSON.parse(
                await readFile(botManifestPath, "utf8"),
            );

            for (const pkg of packages) {
                if (pkg.name === "create-hyperion") continue;

                botManifest.dependencies[pkg.manifest.name] =
                    `file:${pkg.archive}`;
            }

            await writeFile(
                botManifestPath,
                `${JSON.stringify(botManifest, null, 4)}\n`,
            );

            execFileSync("pnpm", ["install", "--prefer-offline"], {
                cwd: botDir,
                stdio: "inherit",
                timeout: 120_000,
                env: {
                    ...process.env,
                    XDG_CACHE_HOME: path.join(temporary, "cache"),
                },
            });
            run("pnpm", ["typecheck"], botDir);

            if (destination) {
                await mkdir(destination, { recursive: true });

                await cp(
                    item.archive,
                    path.join(destination, path.basename(item.archive)),
                );
            }

            console.log(
                `PASS ${item.manifest.name} artifacts, packed bin, and pinned versions`,
            );
            continue;
        }

        const consumer = path.join(temporary, `${item.name}-consumer`);
        await configure(consumer, item.name);
        // Core's consumer also integrates JSX; the others stand alone.
        const selected =
            item.name === "core"
                ? packages.filter(
                      pkg => pkg.name === "core" || pkg.name === "jsx",
                  )
                : [item];
        const dependencies = Object.assign(
            {},
            ...selected.map(pkg => ({
                ...pkg.manifest.peerDependencies,
                [pkg.manifest.name]: `file:${pkg.archive}`,
            })),
        );

        await writeFile(
            path.join(consumer, "package.json"),
            JSON.stringify({
                name: `hyperion-${item.name}-consumer`,
                private: true,
                type: "module",
                packageManager: workspace.packageManager,
                dependencies: {
                    ...dependencies,
                    ...(item.name !== "jsx"
                        ? {
                              valibot: packages.find(pkg => pkg.name === "core")
                                  .manifest.devDependencies.valibot,
                          }
                        : {}),
                    typescript: workspace.devDependencies.typescript,
                    "@types/node": workspace.devDependencies["@types/node"],
                    tsx: workspace.devDependencies.tsx,
                },
            }),
        );

        const pnpm = args =>
            execFileSync("pnpm", args, {
                cwd: consumer,
                stdio: "inherit",
                timeout: 120_000,
                env: {
                    ...process.env,
                    XDG_CACHE_HOME: path.join(temporary, "cache"),
                },
            });
        // Seed this independent project's metadata/lockfile, then prove offline reconstruction.
        pnpm(["install", "--ignore-scripts"]);

        await rm(path.join(consumer, "node_modules"), {
            recursive: true,
            force: true,
        });

        pnpm(["install", "--offline", "--frozen-lockfile", "--ignore-scripts"]);
        run(process.execPath, [path.join(consumer, "smoke.mjs")], consumer);
        types(consumer);
        tsx(consumer, runs[item.name][1]);

        if (item.name === "core") {
            tsx(consumer, "jsx-integration.tsx");
            run(
                process.execPath,
                [path.join(consumer, "cli-smoke.mjs")],
                consumer,
            );
        }

        if (destination) {
            await mkdir(destination, { recursive: true });

            await cp(
                item.archive,
                path.join(destination, path.basename(item.archive)),
            );
        }

        console.log(
            `PASS ${item.manifest.name} artifacts, published exports, ESM, NodeNext, tsx and native identity`,
        );
    }
} finally {
    for (const source of sources) {
        await rm(source, { recursive: true, force: true });
    }

    await rm(temporary, { recursive: true, force: true });
}
