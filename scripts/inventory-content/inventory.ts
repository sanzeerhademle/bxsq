#!/usr/bin/env node
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ContentInventoryError,
  DEFAULT_CONFIG_PATH,
  runInventory,
} from "../../src/content/index.ts";

function parseArgs(argv: string[], defaultRoot: string): {
  projectRoot: string;
  configPath: string;
} {
  let projectRoot = defaultRoot;
  let configPath = DEFAULT_CONFIG_PATH;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--root" || arg === "-r") {
      const value = argv[++index];
      if (!value) {
        throw new Error(`Missing value for ${arg}`);
      }
      projectRoot = resolve(value);
    } else if (arg === "--config" || arg === "-c") {
      const value = argv[++index];
      if (!value) {
        throw new Error(`Missing value for ${arg}`);
      }
      configPath = value;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: node scripts/inventory-content/inventory.ts [--root <dir>] [--config <path>]",
          "",
          "Reads config/content-rules.json, scans Markdown content assets,",
          "and writes content-manifest.json into the project root.",
        ].join("\n"),
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { projectRoot, configPath };
}

function main(): void {
  try {
    const defaultRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)));
    const options = parseArgs(process.argv.slice(2), defaultRoot);
    const manifest = runInventory(options);
    console.log(
      `Inventory complete: ${manifest.total} entries -> ${options.configPath === DEFAULT_CONFIG_PATH ? "content-manifest.json" : "configured output"}`,
    );
  } catch (error) {
    const message =
      error instanceof ContentInventoryError
        ? `[${error.code}] ${error.message}`
        : error instanceof Error
          ? error.message
          : String(error);
    console.error(`Inventory failed: ${message}`);
    process.exitCode = 1;
  }
}

main();
