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

/** Build a manifest for all content assets described by the rules. */
export function buildManifest(
  projectRoot: string,
  rules: CompiledContentRules,
  now: Date = new Date(),
): ContentManifest {
  const contentRoot = resolveContentRoot(projectRoot, rules);
  let files: string[];
  try {
    files = discoverContentFiles(contentRoot, rules);
  } catch (cause) {
    throw new ContentInventoryError(
      "CONTENT_SCAN_ERROR",
      `Cannot scan content root "${contentRoot}"`,
      { cause },
    );
  }

  const entries = files.map((file) => parseContentFile(contentRoot, file, rules));
  if (rules.manifest.sortBy === "file") {
    entries.sort((a, b) => compareStrings(a.file, b.file));
  }

  return {
    schemaVersion: rules.manifest.schemaVersion,
    generatedAt: now.toISOString(),
    rulesVersion: rules.version,
    contentRoot: relative(projectRoot, contentRoot).replace(/\\/g, "/") || ".",
    total: entries.length,
    fields: [
      "file",
      "title",
      "column",
      "topic",
      "source",
      "date",
      "time",
      "year",
      "bytes",
      "sha256",
    ],
    entries,
  };
}

/** Write the manifest to the configured path inside the project root. */
export function writeManifest(
  projectRoot: string,
  rules: CompiledContentRules,
  manifest: ContentManifest,
): string {
  const outputPath = resolveWithinProject(projectRoot, rules.outputManifest);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return outputPath;
}

/** End-to-end inventory run driven entirely by config/content-rules.json. */
export function runInventory(options: InventoryOptions): ContentManifest {
  const projectRoot = resolve(options.projectRoot);
  const configPath = resolveWithinProject(
    projectRoot,
    options.configPath ?? DEFAULT_CONFIG_PATH,
  );
  const rules = loadRules(configPath);
  const manifest = buildManifest(projectRoot, rules, options.now);
  writeManifest(projectRoot, rules, manifest);
  return manifest;
}
