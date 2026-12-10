#!/usr/bin/env node
import { runCreateCli } from "./index.ts";

const exitCode = await runCreateCli(process.argv.slice(2));
process.exitCode = exitCode;
