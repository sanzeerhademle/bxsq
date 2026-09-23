import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { ContentInventoryError } from "./errors.ts";
import { parseContentFile } from "./parser.ts";
import {
  isIgnoredPath,
  loadRules,
  resolveContentRoot,
  resolveWithinProject,
  type CompiledContentRules,
} from "./rules.ts";

/** Manifest written to the configured output path. */
export interface ContentManifest {
  schemaVersion: number;
  generatedAt: string;
  rulesVersion: number;
  contentRoot: string;
  total: number;
  fields: string[];
  entries: ReturnType<typeof parseContentFile>[];
}

export interface InventoryOptions {
  projectRoot: string;
  configPath?: string;
  now?: Date;
}

export const DEFAULT_CONFIG_PATH = "config/content-rules.json";

/** Compare strings deterministically independent of host locale. */
function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Discover eligible content file names under the resolved content root. */
export function discoverContentFiles(
  contentRoot: string,
  rules: CompiledContentRules,
): string[] {
  if (rules.ignore.rootOnly) {
    const names = readdirSync(contentRoot);
    return names
      .filter((name) => !isIgnoredPath(name, rules))
      .sort(compareStrings);
  }

  const found: string[] = [];
  const walk = (directory: string): void => {
    const names = readdirSync(directory).sort(compareStrings);
    for (const name of names) {
      const absolute = join(directory, name);
      const rel = relative(contentRoot, absolute).replace(/\\/g, "/");
      if (statSync(absolute).isDirectory()) {
        if (!isIgnoredPath(rel, rules)) {
          walk(absolute);
        }
      } else if (!isIgnoredPath(rel, rules)) {
        found.push(rel);
      }
    }
  };
  walk(contentRoot);
  return found.sort(compareStrings);
}
