import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { HyperionClient } from "@hyperion-js/core";

type ClientOptions = Parameters<typeof HyperionClient.create>[0];

type DevRootOptions = {
    /**
     * Create the root inside `apps/dev-bot` instead of the OS temp directory.
     * TSX handlers need it: re-exported from the OS temp directory, they fail
     * to load with "Expected a default export from define…()".
     */
    inPackage?: boolean;
};

/**
 * Creates a temporary bot root that re-exports selected dev-bot modules and is
 * removed when the test ends. Each entry maps a file under the root's `src/` to
 * a module under `apps/dev-bot/src/`.
 */
export const createDevRoot = async (
    t: Pick<TestContext, "after">,
    prefix: string,
    modules: readonly (readonly [target: string, source: string])[],
    { inPackage = false }: DevRootOptions = {},
) => {
    const parent = inPackage
        ? fileURLToPath(new URL("../../", import.meta.url))
        : os.tmpdir();

    const root = await mkdtemp(
        path.join(
            parent,
            inPackage ? `.consumer-${prefix}-` : `hyperion-${prefix}-`,
        ),
    );

    t.after(() => rm(root, { recursive: true, force: true }));

    for (const [target, source] of modules) {
        const file = path.join(root, "src", target);
        const url = new URL(`../../src/${source}`, import.meta.url);

        await mkdir(path.dirname(file), { recursive: true });

        await writeFile(
            file,
            `export { default } from ${JSON.stringify(url.href)};`,
        );
    }

    return root;
};

/** Creates a silent client on `root` that is destroyed when the test ends. */
export const createDevClient = async (
    t: Pick<TestContext, "after">,
    root: string,
    options: Partial<ClientOptions> = {},
) => {
    const client = await HyperionClient.create({
        name: "Test",
        root,
        discord: { intents: [] },
        logging: false,
        ...options,
    });

    t.after(() => client.destroy());

    return client;
};
