import { chmod, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkspaceVersions } from "../dist/versions.js";

const packageRoot = fileURLToPath(new URL("../", import.meta.url));
const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

const versions = await loadWorkspaceVersions(repoRoot);

await writeFile(
    path.join(packageRoot, "dist/versions.json"),
    `${JSON.stringify(versions, null, 4)}\n`,
);

await chmod(path.join(packageRoot, "dist/bin.js"), 0o755);
