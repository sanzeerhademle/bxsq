/** Stage 1: discover eligible content files under the resolved content root. */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ContentScanError, toInventoryError } from "../core/errors.ts";
import type {
  CompiledContentRules,
  DiscoveryResult,
  FileDiscoverer,
} from "../core/contracts.ts";
import {
  isIgnoredDirectory,
  isIgnoredPath,
  resolveContentRoot,
} from "../core/rules.ts";
import { splitFileName } from "../core/file-names.ts";
import { compareStrings, toPosixPath } from "../utils/text.ts";

/** Walk a single content root and return POSIX-style relative file paths. */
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
      const rel = toPosixPath(relative(contentRoot, absolute));
      const split = splitFileName(rel, rules.filename.extension);
      if (statSync(absolute).isDirectory()) {
        if (!isIgnoredPath(split.relativePath, rules)) {
          walk(absolute);
        }
      } else if (!isIgnoredPath(split.relativePath, rules)) {
        found.push(split.relativePath);
      }
    }
  };
  walk(contentRoot);
  return found.sort(compareStrings);
}

/** Discoverer implementation backed by the local filesystem. */
export const fsFileDiscoverer: FileDiscoverer = {
  discover(contentRoot: string, rules: CompiledContentRules): DiscoveryResult {
    const root = resolveContentRoot(contentRoot, rules);
    try {
      return { contentRoot: root, files: discoverContentFiles(root, rules) };
    } catch (cause) {
      throw toInventoryError(
        cause,
        (message, options) => new ContentScanError(message, options),
        `Cannot scan content root "${root}"`,
      );
    }
  },
};
