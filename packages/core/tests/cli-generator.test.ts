import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    access,
    mkdir,
    readFile,
    realpath,
    symlink,
    writeFile,
} from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
    ApplicationCommandOptionType,
    ApplicationCommandType,
    ComponentType,
    Events,
} from "discord.js";
import pino from "pino";
import { runCli } from "../src/cli/index.ts";
import { loadEventHandlers } from "../src/events/load-event-handlers.ts";
import { ButtonRegistry } from "../src/registries/button-registry.ts";
import { CommandRegistry } from "../src/registries/command-registry.ts";
import { ModalRegistry } from "../src/registries/modal-registry.ts";
import { SelectMenuRegistry } from "../src/registries/select-menu-registry.ts";
import { createTempRoot } from "./support/temp-root.ts";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const corePackageDir = path.join(repoRoot, "packages/core");
const jsxPackageDir = path.join(repoRoot, "packages/jsx");
const binPath = path.join(corePackageDir, "src/cli/bin.ts");
const tscBin = path.join(repoRoot, "node_modules/.bin/tsc");

const invoke = async (argv: readonly string[], cwd: string) => {
    let stdout = "";
    let stderr = "";

    const exitCode = await runCli(argv, {
        cwd,
        stdout: chunk => {
            stdout += chunk;
        },
        stderr: chunk => {
            stderr += chunk;
        },
    });

    return { exitCode, stdout, stderr };
};

const exists = async (target: string) => {
    try {
        await access(target);

        return true;
    } catch {
        return false;
    }
};

const setupProject = async (
    root: string,
    options: {
        ts?: boolean;
        typeModule?: boolean;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        skipPackageJson?: boolean;
    } = {},
) => {
    const {
        ts = true,
        typeModule = true,
        dependencies = { "@hyperion-js/core": "^1.0.0-beta.0" },
        devDependencies,
        skipPackageJson = false,
    } = options;

    if (!skipPackageJson) {
        await writeFile(
            path.join(root, "package.json"),
            JSON.stringify(
                {
                    name: "test-bot",
                    private: true,
                    ...(typeModule ? { type: "module" } : {}),
                    dependencies,
                    ...(devDependencies ? { devDependencies } : {}),
                },
                null,
                4,
            ),
        );
    }

    if (ts) {
        await writeFile(
            path.join(root, "tsconfig.json"),
            JSON.stringify(
                {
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
                        jsx: "react-jsx",
                        jsxImportSource: "@hyperion-js/jsx",
                    },
                    include: ["src/**/*.ts", "src/**/*.tsx"],
                },
                null,
                4,
            ),
        );
    }
};

const linkWorkspacePackages = async (root: string) => {
    const nodeModules = path.join(root, "node_modules");
    const hyperionScope = path.join(nodeModules, "@hyperion-js");
    const typesScope = path.join(nodeModules, "@types");

    await mkdir(hyperionScope, { recursive: true });
    await mkdir(typesScope, { recursive: true });

    await symlink(corePackageDir, path.join(hyperionScope, "core"), "dir");
    await symlink(jsxPackageDir, path.join(hyperionScope, "jsx"), "dir");

    await symlink(
        await realpath(path.join(corePackageDir, "node_modules/discord.js")),
        path.join(nodeModules, "discord.js"),
        "dir",
    );

    await symlink(
        await realpath(path.join(corePackageDir, "node_modules/valibot")),
        path.join(nodeModules, "valibot"),
        "dir",
    );

    await symlink(
        await realpath(path.join(repoRoot, "node_modules/@types/node")),
        path.join(typesScope, "node"),
        "dir",
    );
};

test("help flags print usage and exit 0", async t => {
    const root = await createTempRoot(t, "hyperion-cli-help-");

    const top = await invoke(["--help"], root);
    assert.equal(top.exitCode, 0);
    assert.match(top.stdout, /Usage: hyperion <command>/);
    assert.equal(top.stderr, "");

    const addHelp = await invoke(["add", "--help"], root);
    assert.equal(addHelp.exitCode, 0);
    assert.match(addHelp.stdout, /Usage: hyperion add <kind> <name>/);
    assert.match(addHelp.stdout, /--defer-update/);
    assert.equal(addHelp.stderr, "");
});

test("walks up to nearest package.json with @hyperion-js/core in dependencies or devDependencies and honors --root", async t => {
    const root = await createTempRoot(t, "hyperion-cli-root-");

    await setupProject(root, {
        ts: true,
        dependencies: {},
        devDependencies: { "@hyperion-js/core": "^1.0.0-beta.0" },
    });

    const nested = path.join(root, "src/helpers/deep");
    await mkdir(nested, { recursive: true });

    const fromNested = await invoke(["add", "command", "ping"], nested);
    assert.equal(fromNested.exitCode, 0, fromNested.stderr);
    assert.ok(await exists(path.join(root, "src/commands/ping.ts")));

    // Outside any Hyperion project fails without --root
    const outside = await createTempRoot(t, "hyperion-cli-outside-");
    const missingRoot = await invoke(["add", "command", "ping"], outside);
    assert.equal(missingRoot.exitCode, 1);
    assert.match(missingRoot.stderr, /@hyperion-js\/core/);
    assert.match(missingRoot.stderr, /--root/);

    // --root overrides discovery
    const explicit = await createTempRoot(t, "hyperion-cli-explicit-");
    await setupProject(explicit, { ts: true, skipPackageJson: true });

    const withRoot = await invoke(
        ["add", "command", "pong", "--root", explicit],
        outside,
    );

    assert.equal(withRoot.exitCode, 0, withRoot.stderr);
    assert.ok(await exists(path.join(explicit, "src/commands/pong.ts")));
});

test("language detection, --ts/--js overrides, --jsx pragmas, and JS type:module refusal", async t => {
    const jsRoot = await createTempRoot(t, "hyperion-cli-js-");
    await setupProject(jsRoot, { ts: false, typeModule: false });

    const refused = await invoke(["add", "command", "ping"], jsRoot);
    assert.equal(refused.exitCode, 1);
    assert.match(refused.stderr, /"type": "module"/);
    assert.equal(
        await exists(path.join(jsRoot, "src/commands/ping.js")),
        false,
    );

    // Passing both --ts and --js fails
    const both = await invoke(
        ["add", "command", "ping", "--ts", "--js"],
        jsRoot,
    );

    assert.equal(both.exitCode, 1);
    assert.match(both.stderr, /--ts.*--js/);

    // --ts overrides missing tsconfig.json
    const forcedTs = await invoke(["add", "command", "ping", "--ts"], jsRoot);
    assert.equal(forcedTs.exitCode, 0, forcedTs.stderr);
    assert.ok(await exists(path.join(jsRoot, "src/commands/ping.ts")));

    // Enable ESM in package.json and test JS + JSX generation
    await setupProject(jsRoot, { ts: false, typeModule: true });

    const jsCmd = await invoke(["add", "command", "hello"], jsRoot);
    assert.equal(jsCmd.exitCode, 0, jsCmd.stderr);
    assert.ok(await exists(path.join(jsRoot, "src/commands/hello.js")));

    const jsxCmd = await invoke(
        ["add", "command", "tools.echo", "--jsx"],
        jsRoot,
    );

    assert.equal(jsxCmd.exitCode, 0, jsxCmd.stderr);

    const jsxSource = await readFile(
        path.join(jsRoot, "src/commands/[tools]/echo.jsx"),
        "utf8",
    );

    assert.ok(
        jsxSource.startsWith(
            "/** @jsxRuntime automatic */\n/** @jsxImportSource @hyperion-js/jsx */\n\n",
        ),
        jsxSource,
    );

    // Auto-created parent index uses .js without JSX pragmas
    const parentIndex = await readFile(
        path.join(jsRoot, "src/commands/[tools]/index.js"),
        "utf8",
    );

    assert.match(parentIndex, /^import \{ defineParentCommand \}/);

    // --js overrides present tsconfig.json; --jsx in TS gives .tsx without pragmas
    const tsRoot = await createTempRoot(t, "hyperion-cli-ts-override-");
    await setupProject(tsRoot, { ts: true, typeModule: true });

    const forcedJs = await invoke(["add", "command", "ping", "--js"], tsRoot);
    assert.equal(forcedJs.exitCode, 0, forcedJs.stderr);
    assert.ok(await exists(path.join(tsRoot, "src/commands/ping.js")));

    const tsxCmd = await invoke(["add", "command", "card", "--jsx"], tsRoot);
    assert.equal(tsxCmd.exitCode, 0, tsxCmd.stderr);

    const tsxSource = await readFile(
        path.join(tsRoot, "src/commands/card.tsx"),
        "utf8",
    );

    assert.doesNotMatch(tsxSource, /@jsxImportSource/);
});

test("dry-run prints planned paths, placeholders, and full contents without writing", async t => {
    const root = await createTempRoot(t, "hyperion-cli-dry-");
    await setupProject(root, { ts: true });

    const result = await invoke(
        [
            "add",
            "command",
            "tools.runtime.version",
            "--option",
            "format:string",
            "--option",
            "target:string:required:autocomplete",
            "--dry-run",
        ],
        root,
    );

    assert.equal(result.exitCode, 0, result.stderr);
    assert.match(result.stdout, /src\/commands\/\[tools\]\/index\.ts/);
    assert.match(
        result.stdout,
        /src\/commands\/\[tools\]\/\{runtime\}\/index\.ts/,
    );
    assert.match(
        result.stdout,
        /src\/commands\/\[tools\]\/\{runtime\}\/version\.ts/,
    );
    assert.match(result.stdout, /Placeholders to fill in:/);
    assert.match(result.stdout, /defineParentCommand/);
    assert.match(result.stdout, /defineSubcommandGroup/);
    assert.match(result.stdout, /defineSubcommand/);
    assert.equal(await exists(path.join(root, "src")), false);

    // Required option appears before optional option
    const targetIndex = result.stdout.indexOf('name: "target"');
    const formatIndex = result.stdout.indexOf('name: "format"');
    assert.ok(targetIndex > 0 && formatIndex > targetIndex);
});

test("reuses existing parent and group folders, enforces --category agreement, and keeps writes all-or-nothing", async t => {
    const root = await createTempRoot(t, "hyperion-cli-reuse-");
    await setupProject(root, { ts: true });

    const first = await invoke(
        ["add", "command", "tools.runtime.version", "--category", "dev"],
        root,
    );

    assert.equal(first.exitCode, 0, first.stderr);
    assert.ok(
        await exists(path.join(root, "src/commands/(dev)/[tools]/index.ts")),
    );
    assert.ok(
        await exists(
            path.join(root, "src/commands/(dev)/[tools]/{runtime}/index.ts"),
        ),
    );
    assert.ok(
        await exists(
            path.join(root, "src/commands/(dev)/[tools]/{runtime}/version.ts"),
        ),
    );

    // Customise parent index so we can prove it is never overwritten
    const parentIndexPath = path.join(
        root,
        "src/commands/(dev)/[tools]/index.ts",
    );
    const customParent =
        'import { defineParentCommand } from "@hyperion-js/core";\nexport default defineParentCommand({ data: { description: "Custom parent." } });\n';
    await writeFile(parentIndexPath, customParent);

    // Adding another subcommand without --category reuses (dev)/[tools]
    const second = await invoke(["add", "command", "tools.echo"], root);
    assert.equal(second.exitCode, 0, second.stderr);
    assert.ok(
        await exists(path.join(root, "src/commands/(dev)/[tools]/echo.ts")),
    );
    assert.equal(await exists(path.join(root, "src/commands/[tools]")), false);
    assert.doesNotMatch(second.stdout, /\[tools\]\/index\.ts/);

    // Adding with matching --category succeeds and reuses {runtime}
    const third = await invoke(
        ["add", "command", "tools.runtime.uptime", "--category", "dev"],
        root,
    );

    assert.equal(third.exitCode, 0, third.stderr);
    assert.ok(
        await exists(
            path.join(root, "src/commands/(dev)/[tools]/{runtime}/uptime.ts"),
        ),
    );
    assert.doesNotMatch(third.stdout, /\{runtime\}\/index\.ts/);

    // Disagreeing --category fails
    const badCategory = await invoke(
        ["add", "command", "tools.ping", "--category", "ops"],
        root,
    );

    assert.equal(badCategory.exitCode, 1);
    assert.match(badCategory.stderr, /--category/);

    // --force overwrites ONLY the main file, never existing parent or group index
    const forced = await invoke(
        [
            "add",
            "command",
            "tools.echo",
            "--description",
            "Updated echo.",
            "--force",
        ],
        root,
    );

    assert.equal(forced.exitCode, 0, forced.stderr);
    assert.equal(await readFile(parentIndexPath, "utf8"), customParent);
    assert.match(
        await readFile(
            path.join(root, "src/commands/(dev)/[tools]/echo.ts"),
            "utf8",
        ),
        /Updated echo\./,
    );

    // All-or-nothing: existing target file prevents creating missing parent/group index
    const groupDir = path.join(root, "src/commands/[admin]/{roles}");
    await mkdir(groupDir, { recursive: true });
    await writeFile(path.join(groupDir, "list.ts"), "export default {};\n");

    const blocked = await invoke(["add", "command", "admin.roles.list"], root);
    assert.equal(blocked.exitCode, 1);
    assert.match(blocked.stderr, /already exists/);
    assert.equal(
        await exists(path.join(root, "src/commands/[admin]/index.ts")),
        false,
    );
    assert.equal(await exists(path.join(groupDir, "index.ts")), false);
});

test("duplicate detection rejects standalone/parent and direct-subcommand/group collisions", async t => {
    const root = await createTempRoot(t, "hyperion-cli-dupes-");
    await setupProject(root, { ts: true });

    assert.equal((await invoke(["add", "command", "ping"], root)).exitCode, 0);

    // Existing target file without --force
    const dupeFile = await invoke(["add", "command", "ping"], root);
    assert.equal(dupeFile.exitCode, 1);
    assert.match(dupeFile.stderr, /already exists/);

    // Subcommand parent colliding with existing standalone ping.ts
    const parentCollision = await invoke(["add", "command", "ping.sub"], root);
    assert.equal(parentCollision.exitCode, 1);
    assert.match(parentCollision.stderr, /standalone command/);
    assert.equal(await exists(path.join(root, "src/commands/[ping]")), false);

    // Standalone command colliding with existing [tools] parent folder
    assert.equal(
        (await invoke(["add", "command", "tools.echo"], root)).exitCode,
        0,
    );
    const standaloneCollision = await invoke(["add", "command", "tools"], root);
    assert.equal(standaloneCollision.exitCode, 1);
    assert.match(standaloneCollision.stderr, /parent folder/);

    // Group colliding with direct subcommand tools.echo
    const groupCollision = await invoke(
        ["add", "command", "tools.echo.run"],
        root,
    );

    assert.equal(groupCollision.exitCode, 1);
    assert.match(groupCollision.stderr, /direct subcommand/);

    // Direct subcommand colliding with existing {runtime} group
    assert.equal(
        (await invoke(["add", "command", "tools.runtime.info"], root)).exitCode,
        0,
    );

    const directCollision = await invoke(
        ["add", "command", "tools.runtime"],
        root,
    );

    assert.equal(directCollision.exitCode, 1);
    assert.match(directCollision.stderr, /subcommand group folder/);

    // Standalone command with the same name in another category
    const categoryCollision = await invoke(
        ["add", "command", "ping", "--category", "misc"],
        root,
    );

    assert.equal(categoryCollision.exitCode, 1);
    assert.match(categoryCollision.stderr, /already defines it/);
    assert.equal(await exists(path.join(root, "src/commands/(misc)")), false);
});

test("context-menu commands, option validation, and flag errors", async t => {
    const root = await createTempRoot(t, "hyperion-cli-errors-");
    await setupProject(root, { ts: true });

    // Valid user & message context menus with spaces and dots
    const userMenu = await invoke(
        [
            "add",
            "command",
            "Inspect User",
            "--type",
            "user",
            "--category",
            "context-menus",
            "--guard",
            "ownerOnly",
        ],
        root,
    );

    assert.equal(userMenu.exitCode, 0, userMenu.stderr);
    assert.ok(
        await exists(
            path.join(root, "src/commands/(context-menus)/inspect-user.ts"),
        ),
    );

    const msgMenu = await invoke(
        ["add", "command", "v1.0 Quote Message", "--type", "message"],
        root,
    );

    assert.equal(msgMenu.exitCode, 0, msgMenu.stderr);
    assert.ok(
        await exists(path.join(root, "src/commands/v1-0-quote-message.ts")),
    );

    // Errors on context menus with --option or --description
    const ctxWithOption = await invoke(
        [
            "add",
            "command",
            "Inspect",
            "--type",
            "user",
            "--option",
            "text:string",
        ],
        root,
    );

    assert.equal(ctxWithOption.exitCode, 1);
    assert.match(ctxWithOption.stderr, /--option/);

    const ctxWithDesc = await invoke(
        [
            "add",
            "command",
            "Inspect",
            "--type",
            "message",
            "--description",
            "Nope",
        ],
        root,
    );

    assert.equal(ctxWithDesc.exitCode, 1);
    assert.match(ctxWithDesc.stderr, /--description/);

    // >3 parts, uppercase chat-input name, bad autocomplete option type
    const tooDeep = await invoke(["add", "command", "a.b.c.d"], root);
    assert.equal(tooDeep.exitCode, 1);
    assert.match(tooDeep.stderr, /at most 3/);

    const upper = await invoke(["add", "command", "Ping"], root);
    assert.equal(upper.exitCode, 1);
    assert.match(upper.stderr, /lowercase/);

    const badAutocomplete = await invoke(
        ["add", "command", "pick", "--option", "flag:boolean:autocomplete"],
        root,
    );

    assert.equal(badAutocomplete.exitCode, 1);
    assert.match(badAutocomplete.stderr, /--option/);
    assert.match(badAutocomplete.stderr, /autocomplete/);

    // Component flag errors
    const bothDefers = await invoke(
        ["add", "button", "ok", "--defer", "--defer-update"],
        root,
    );

    assert.equal(bothDefers.exitCode, 1);
    assert.match(bothDefers.stderr, /--defer/);

    const cmdDeferUpdate = await invoke(
        ["add", "command", "ok", "--defer-update"],
        root,
    );

    assert.equal(cmdDeferUpdate.exitCode, 1);
    assert.match(cmdDeferUpdate.stderr, /--defer-update/);

    const unknownGuard = await invoke(
        ["add", "command", "ok", "--guard", "adminOnly"],
        root,
    );

    assert.equal(unknownGuard.exitCode, 1);
    assert.match(unknownGuard.stderr, /--guard/);

    const unknownKind = await invoke(["add", "widget", "foo"], root);
    assert.equal(unknownKind.exitCode, 1);
    assert.match(unknownKind.stderr, /widget/);

    const unknownFlag = await invoke(
        ["add", "command", "ping", "--bogus"],
        root,
    );

    assert.equal(unknownFlag.exitCode, 1);
    assert.match(unknownFlag.stderr, /--bogus/);
});

test("schema library auto-detection, --schema override, and component filenames", async t => {
    const noneRoot = await createTempRoot(t, "hyperion-cli-schema-none-");
    await setupProject(noneRoot, { ts: true });

    const noSchema = await invoke(
        ["add", "button", "ticket.close", "--params", "ticketId,owner"],
        noneRoot,
    );

    assert.equal(noSchema.exitCode, 1);
    assert.match(noSchema.stderr, /valibot, zod, or arktype/);

    // --schema overrides missing dependency
    const zodOverride = await invoke(
        [
            "add",
            "button",
            "ticket.close",
            "--params",
            "ticketId,owner",
            "--schema",
            "zod",
        ],
        noneRoot,
    );

    assert.equal(zodOverride.exitCode, 0, zodOverride.stderr);

    const zodButton = await readFile(
        path.join(noneRoot, "src/buttons/ticket-close.ts"),
        "utf8",
    );

    assert.match(zodButton, /import \{ z \} from "zod";/);
    assert.match(zodButton, /ticketId: z\.string\(\)/);
    assert.doesNotMatch(zodButton, /customId: "ticket\.close"/);

    // Multiple installed schema libraries fail without --schema
    const multiRoot = await createTempRoot(t, "hyperion-cli-schema-multi-");

    await setupProject(multiRoot, {
        ts: true,
        dependencies: {
            "@hyperion-js/core": "^1.0.0-beta.0",
            valibot: "^1.5.0",
            arktype: "^2.0.0",
        },
    });

    const ambiguous = await invoke(
        ["add", "modal", "ticket.rename", "--params", "ticketId"],
        multiRoot,
    );

    assert.equal(ambiguous.exitCode, 1);
    assert.match(ambiguous.stderr, /Multiple Standard Schema libraries/);
    assert.match(ambiguous.stderr, /--schema/);

    const arkOverride = await invoke(
        [
            "add",
            "modal",
            "ticket.rename",
            "--params",
            "ticketId",
            "--schema",
            "arktype",
            "--file",
            "rename-ticket",
        ],
        multiRoot,
    );

    assert.equal(arkOverride.exitCode, 0, arkOverride.stderr);

    const arkModal = await readFile(
        path.join(multiRoot, "src/modals/rename-ticket.ts"),
        "utf8",
    );

    assert.match(arkModal, /import \{ type \} from "arktype";/);
    assert.match(arkModal, /ticketId: "string"/);

    // Single installed schema library (valibot) is chosen automatically
    const valibotRoot = await createTempRoot(t, "hyperion-cli-schema-valibot-");

    await setupProject(valibotRoot, {
        ts: true,
        dependencies: {
            "@hyperion-js/core": "^1.0.0-beta.0",
            valibot: "^1.5.0",
        },
    });

    const autoValibot = await invoke(
        [
            "add",
            "select-menu",
            "ticket.assign",
            "--type",
            "user",
            "--params",
            "ticketId,owner",
        ],
        valibotRoot,
    );

    assert.equal(autoValibot.exitCode, 0, autoValibot.stderr);

    const valibotSelect = await readFile(
        path.join(valibotRoot, "src/select-menus/ticket-assign.ts"),
        "utf8",
    );

    assert.match(valibotSelect, /import \* as v from "valibot";/);
    assert.match(valibotSelect, /ComponentType\.UserSelect/);
    assert.match(valibotSelect, /ticketId: v\.string\(\)/);
});

test("event spelling normalization and close-match suggestions", async t => {
    const root = await createTempRoot(t, "hyperion-cli-events-");
    await setupProject(root, { ts: true });

    assert.equal(
        (await invoke(["add", "event", "messageCreate"], root)).exitCode,
        0,
    );
    assert.ok(
        await exists(
            path.join(root, "src/events/messageCreate/messageCreate.ts"),
        ),
    );

    assert.equal(
        (
            await invoke(
                ["add", "event", "MESSAGE_CREATE", "10-log", "--once"],
                root,
            )
        ).exitCode,
        0,
    );

    const upperEvent = await readFile(
        path.join(root, "src/events/messageCreate/10-log.ts"),
        "utf8",
    );

    assert.match(upperEvent, /event: Events\.MessageCreate/);
    assert.match(upperEvent, /once: true/);

    assert.equal(
        (await invoke(["add", "event", "role-create", "audit"], root)).exitCode,
        0,
    );

    const roleEvent = await readFile(
        path.join(root, "src/events/roleCreate/audit.ts"),
        "utf8",
    );

    assert.match(roleEvent, /event: Events\.GuildRoleCreate/);

    const badEvent = await invoke(["add", "event", "mesage-crate"], root);
    assert.equal(badEvent.exitCode, 1);
    assert.match(badEvent.stderr, /Unknown Discord client event/);
    assert.match(badEvent.stderr, /messageCreate/);
});

test("generated TypeScript handlers pass tsc --noEmit against workspace @hyperion-js/core", async t => {
    const root = await createTempRoot(t, "hyperion-cli-typecheck-");

    await setupProject(root, {
        ts: true,
        dependencies: {
            "@hyperion-js/core": "^1.0.0-beta.0",
            valibot: "^1.5.0",
        },
    });

    await linkWorkspacePackages(root);

    const commands: (readonly string[])[] = [
        [
            "add",
            "command",
            "ping",
            "--description",
            "Check latency.",
            "--public",
            "--defer",
            "--guard",
            "ownerOnly",
            "--guard",
            "guildOnly",
        ],
        [
            "add",
            "command",
            "tools.echo",
            "--option",
            "text:string:required:autocomplete",
            "--option",
            "count:integer:autocomplete",
            "--option",
            "ratio:number",
            "--option",
            "loud:boolean",
            "--option",
            "target:user",
            "--option",
            "channel:channel",
            "--option",
            "role:role",
            "--option",
            "entity:mentionable",
            "--option",
            "file:attachment",
        ],
        ["add", "command", "tools.runtime.version", "--jsx"],
        [
            "add",
            "command",
            "search",
            "--option",
            "query:string:required:autocomplete",
        ],
        ["add", "command", "Inspect User", "--type", "user"],
        ["add", "command", "Quote Message", "--type", "message"],
        [
            "add",
            "button",
            "profile.refresh",
            "--defer-update",
            "--guard",
            "ownerOnly",
        ],
        [
            "add",
            "button",
            "ticket.close",
            "--params",
            "ticketId,owner",
            "--public",
        ],
        ["add", "select-menu", "colour.choose"],
        ["add", "select-menu", "role.choose", "--type", "role"],
        [
            "add",
            "select-menu",
            "user.choose",
            "--type",
            "user",
            "--params",
            "id",
        ],
        ["add", "select-menu", "entity.choose", "--type", "mentionable"],
        [
            "add",
            "select-menu",
            "channel.choose",
            "--type",
            "channel",
            "--defer",
        ],
        ["add", "modal", "feedback.submit"],
        [
            "add",
            "modal",
            "ticket.rename",
            "--params",
            "ticketId,owner",
            "--defer-update",
        ],
        ["add", "event", "CLIENT_READY", "20-details", "--once"],
        ["add", "event", "message-create"],
    ];

    for (const args of commands) {
        const result = await invoke(args, root);
        assert.equal(
            result.exitCode,
            0,
            `Failed "${args.join(" ")}": ${result.stderr}`,
        );
    }

    try {
        execFileSync(
            tscBin,
            ["--noEmit", "-p", path.join(root, "tsconfig.json")],
            {
                cwd: root,
                encoding: "utf8",
                stdio: "pipe",
            },
        );
    } catch (error) {
        const output =
            error && typeof error === "object" && "stdout" in error
                ? String((error as { stdout: unknown }).stdout)
                : String(error);
        assert.fail(`Generated TypeScript failed typecheck:\n${output}`);
    }
});

test("generated JavaScript handlers load through Hyperion registries without logging in", async t => {
    const root = await createTempRoot(t, "hyperion-cli-js-load-");

    await setupProject(root, {
        ts: false,
        typeModule: true,
        dependencies: {
            "@hyperion-js/core": "^1.0.0-beta.0",
            valibot: "^1.5.0",
        },
    });

    await linkWorkspacePackages(root);

    const commands: (readonly string[])[] = [
        ["add", "command", "ping", "--public"],
        [
            "add",
            "command",
            "tools.echo",
            "--option",
            "text:string:required:autocomplete",
        ],
        ["add", "command", "tools.runtime.version"],
        ["add", "command", "Inspect User", "--type", "user"],
        ["add", "command", "Quote Message", "--type", "message"],
        ["add", "button", "profile.refresh", "--defer-update"],
        ["add", "button", "ticket.close", "--params", "ticketId,owner"],
        ["add", "select-menu", "colour.choose"],
        [
            "add",
            "select-menu",
            "role.choose",
            "--type",
            "role",
            "--params",
            "id",
        ],
        ["add", "modal", "feedback.submit"],
        ["add", "modal", "ticket.rename", "--params", "ticketId"],
        ["add", "event", "CLIENT_READY", "20-details", "--once"],
        ["add", "event", "message-create"],
    ];

    for (const args of commands) {
        const result = await invoke(args, root);
        assert.equal(
            result.exitCode,
            0,
            `Failed "${args.join(" ")}": ${result.stderr}`,
        );
    }

    const commandRegistry = new CommandRegistry();
    await commandRegistry.load(root);

    const ping = commandRegistry.resolve("ping");
    assert.ok(ping);
    assert.equal(ping.ephemeral, false);

    const echo = commandRegistry.resolve(
        "tools",
        ApplicationCommandType.ChatInput,
        "echo",
    );
    assert.ok(echo);
    assert.equal(typeof echo.autocomplete, "function");
    assert.equal(
        echo.data.options?.[0]?.type,
        ApplicationCommandOptionType.String,
    );

    const version = commandRegistry.resolve(
        "tools",
        ApplicationCommandType.ChatInput,
        "version",
        "runtime",
    );
    assert.ok(version);

    assert.ok(
        commandRegistry.resolve("Inspect User", ApplicationCommandType.User),
    );
    assert.ok(
        commandRegistry.resolve(
            "Quote Message",
            ApplicationCommandType.Message,
        ),
    );

    const buttonRegistry = new ButtonRegistry();
    await buttonRegistry.load(root);
    assert.ok(buttonRegistry.has("profile.refresh"));
    assert.equal(buttonRegistry.get("profile.refresh")?.defer, "update");
    const closeTicketModule = (await import(
        path.join(root, "src/buttons/ticket-close.js")
    )) as { ticketCloseParams: Parameters<ButtonRegistry["build"]>[0] };
    assert.ok(
        buttonRegistry.build(closeTicketModule.ticketCloseParams, {
            ticketId: "1",
            owner: "2",
        }),
    );

    const selectRegistry = new SelectMenuRegistry();
    await selectRegistry.load(root);
    assert.equal(
        selectRegistry.get("colour.choose")?.componentType,
        ComponentType.StringSelect,
    );
    const roleSelectModule = (await import(
        path.join(root, "src/select-menus/role-choose.js")
    )) as { roleChooseParams: Parameters<SelectMenuRegistry["build"]>[0] };
    assert.ok(
        selectRegistry.build(roleSelectModule.roleChooseParams, { id: "1" }),
    );

    const modalRegistry = new ModalRegistry();
    await modalRegistry.load(root);
    assert.ok(modalRegistry.has("feedback.submit"));
    const renameModalModule = (await import(
        path.join(root, "src/modals/ticket-rename.js")
    )) as { ticketRenameParams: Parameters<ModalRegistry["build"]>[0] };
    assert.ok(
        modalRegistry.build(renameModalModule.ticketRenameParams, {
            ticketId: "1",
        }),
    );

    const logger = pino({ enabled: false });
    const events = await loadEventHandlers(root, logger);
    assert.equal(events.get(Events.ClientReady)?.[0]?.handler.once, true);
    assert.equal(events.get(Events.MessageCreate)?.length, 1);
});

test("bin entrypoint runs natively under Node and returns non-zero exit code on errors", async t => {
    const root = await createTempRoot(t, "hyperion-cli-bin-");
    await setupProject(root, { ts: true });

    const output = execFileSync(
        process.execPath,
        [binPath, "add", "command", "ping", "--dry-run"],
        { cwd: root, encoding: "utf8" },
    );
    assert.match(output, /src\/commands\/ping\.ts/);

    assert.throws(
        () =>
            execFileSync(process.execPath, [binPath, "add", "unknown", "x"], {
                cwd: root,
                encoding: "utf8",
                stdio: "pipe",
            }),
        (error: unknown) => {
            assert.ok(error && typeof error === "object" && "status" in error);
            assert.equal((error as { status: number }).status, 1);

            return true;
        },
    );
});

test("edge cases: uncategorized parent conflict, invalid params/file/description, max-length descriptions, and JSX loading", async t => {
    const root = await createTempRoot(t, "hyperion-cli-edges-");

    await setupProject(root, {
        ts: false,
        typeModule: true,
        dependencies: {
            "@hyperion-js/core": "^1.0.0-beta.0",
            valibot: "^1.5.0",
        },
    });

    await linkWorkspacePackages(root);

    // Uncategorized parent disagrees with --category
    assert.equal(
        (await invoke(["add", "command", "tools.ping"], root)).exitCode,
        0,
    );

    const uncategorizedConflict = await invoke(
        ["add", "command", "tools.echo", "--category", "dev"],
        root,
    );

    assert.equal(uncategorizedConflict.exitCode, 1);
    assert.match(uncategorizedConflict.stderr, /--category/);

    // Invalid --params and --schema without --params
    assert.equal(
        (await invoke(["add", "button", "a:b", "--params", "id"], root))
            .exitCode,
        1,
    );
    assert.equal(
        (await invoke(["add", "button", "ok", "--params", "a,a"], root))
            .exitCode,
        1,
    );
    assert.equal(
        (await invoke(["add", "button", "ok", "--params", "__proto__"], root))
            .exitCode,
        1,
    );

    const schemaNoParams = await invoke(
        ["add", "button", "ok", "--schema", "valibot"],
        root,
    );

    assert.equal(schemaNoParams.exitCode, 1);
    assert.match(schemaNoParams.stderr, /--schema/);

    // Invalid --file and path traversal
    assert.equal(
        (await invoke(["add", "button", "ok", "--file", "index"], root))
            .exitCode,
        1,
    );
    assert.equal(
        (await invoke(["add", "button", "ok", "--file", "ok.test"], root))
            .exitCode,
        1,
    );
    assert.equal(
        (await invoke(["add", "button", "ok", "--file", "../escape"], root))
            .exitCode,
        1,
    );
    assert.equal(
        (await invoke(["add", "event", "messageCreate", "../escape"], root))
            .exitCode,
        1,
    );

    // Invalid --description on non-command or empty/overlong
    assert.equal(
        (await invoke(["add", "button", "ok", "--description", "nope"], root))
            .exitCode,
        1,
    );
    assert.equal(
        (
            await invoke(
                ["add", "command", "bad-desc", "--description", ""],
                root,
            )
        ).exitCode,
        1,
    );
    assert.equal(
        (
            await invoke(
                [
                    "add",
                    "command",
                    "bad-desc",
                    "--description",
                    "x".repeat(101),
                ],
                root,
            )
        ).exitCode,
        1,
    );

    // Max-length 3-part invocation name still produces <=100 char description & loads cleanly
    const p = "a".repeat(32);
    const g = "b".repeat(32);
    const s = "c".repeat(32);
    const longCmd = await invoke(["add", "command", `${p}.${g}.${s}`], root);
    assert.equal(longCmd.exitCode, 0, longCmd.stderr);

    // Generated .jsx file loads cleanly into CommandRegistry
    const jsxCmd = await invoke(["add", "command", "jsx-hello", "--jsx"], root);

    assert.equal(jsxCmd.exitCode, 0, jsxCmd.stderr);

    const registry = new CommandRegistry();
    await registry.load(root);
    assert.ok(registry.resolve("jsx-hello"));
    assert.ok(registry.resolve(p, ApplicationCommandType.ChatInput, s, g));
});
