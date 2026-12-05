import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const binName = process.platform === "win32" ? "hyperion.cmd" : "hyperion";
const bin = path.resolve("node_modules/.bin", binName);
const output = execFileSync(bin, ["add", "command", "ping", "--dry-run"], {
    encoding: "utf8",
    timeout: 30_000,
});

assert.match(output, /src\/commands\/ping\.ts/);
assert.match(output, /defineCommand/);
assert.equal(existsSync(path.resolve("src/commands/ping.ts")), false);
console.log("packed hyperion bin dry-run: PASS");
