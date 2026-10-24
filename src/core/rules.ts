/** Configuration loading, validation, and path resolution for the inventory. */
import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import {
  ContentRulesError,
} from "./errors.ts";
import type {
  CompiledContentRules,
  ContentExtractionRules,
  ContentRules,
  FilenameRules,
  IgnoreRules,
  ManifestRules,
  RulesReader,
} from "./contracts.ts";
import { toPosixPath } from "../utils/text.ts";
import { isRelativePathSafe } from "../utils/validation.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertString(value: unknown, path: string, allowEmpty = false): string {
  if (typeof value !== "string" || (!allowEmpty && value.length === 0)) {
    throw new ContentRulesError(`"${path}" must be a non-empty string`);
  }
  return value;
}

function assertStringArray(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new ContentRulesError(`"${path}" must be an array of strings`);
  }
  return [...value];
}

function assertPositiveInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new ContentRulesError(`"${path}" must be a positive integer`);
  }
  return value;
}

function compileRegex(pattern: string, path: string): RegExp {
  try {
    return new RegExp(pattern);
  } catch (cause) {
    throw new ContentRulesError(`"${path}" is not a valid regular expression`, {
      cause,
    });
  }
}

/** Validate raw rule data and compile the configured patterns. */
export function validateRules(raw: unknown): CompiledContentRules {
  if (!isRecord(raw)) {
    throw new ContentRulesError("Rules document must be a JSON object");
  }

  const version = assertPositiveInteger(raw.version, "version");
  const contentRoot = assertString(raw.contentRoot, "contentRoot");
  const outputManifest = assertString(raw.outputManifest, "outputManifest");

  if (!isRecord(raw.ignore)) {
    throw new ContentRulesError('"ignore" must be an object');
  }
  if (typeof raw.ignore.rootOnly !== "boolean") {
    throw new ContentRulesError('"ignore.rootOnly" must be a boolean');
  }
  if (typeof raw.ignore.hiddenFiles !== "boolean") {
    throw new ContentRulesError('"ignore.hiddenFiles" must be a boolean');
  }
  const ignore: IgnoreRules = {
    rootOnly: raw.ignore.rootOnly,
    directories: assertStringArray(raw.ignore.directories, "ignore.directories"),
    files: assertStringArray(raw.ignore.files, "ignore.files"),
    hiddenFiles: raw.ignore.hiddenFiles,
  };

  if (!isRecord(raw.filename)) {
    throw new ContentRulesError('"filename" must be an object');
  }
  const extension = assertString(raw.filename.extension, "filename.extension");
  if (!extension.startsWith(".")) {
    throw new ContentRulesError('"filename.extension" must start with "."');
  }
  const pattern = assertString(raw.filename.pattern, "filename.pattern");
  const requiredGroups = assertStringArray(
    raw.filename.requiredGroups,
    "filename.requiredGroups",
  );
  const forbiddenInGroups = assertStringArray(
    raw.filename.forbiddenInGroups,
    "filename.forbiddenInGroups",
  );
  const yearGroup = assertString(raw.filename.yearGroup, "filename.yearGroup");
  const filenameRegex = compileRegex(pattern, "filename.pattern");

  for (const group of [...requiredGroups, yearGroup]) {
    if (!filenameRegex.source.includes(`(?<${group}>`)) {
      throw new ContentRulesError(
        `"filename.pattern" is missing named capture group "${group}"`,
      );
    }
  }

  if (!isRecord(raw.content)) {
    throw new ContentRulesError('"content" must be an object');
  }
  const encoding = assertString(raw.content.encoding, "content.encoding");
  if (!Buffer.isEncoding(encoding)) {
    throw new ContentRulesError(
      `Unsupported encoding "${encoding}" ("content.encoding")`,
    );
  }
  const datePattern = assertString(raw.content.datePattern, "content.datePattern");
  const dateRegex = compileRegex(datePattern, "content.datePattern");
  if (!dateRegex.source.includes("(?<date>")) {
    throw new ContentRulesError(
      '"content.datePattern" is missing named capture group "date"',
    );
  }
  const content: ContentExtractionRules = {
    encoding: encoding as BufferEncoding,
    datePattern,
    titleDelimiter: assertString(
      raw.content.titleDelimiter,
      "content.titleDelimiter",
      true,
    ),
    maxTitleLength: assertPositiveInteger(
      raw.content.maxTitleLength,
      "content.maxTitleLength",
    ),
  };

  if (!isRecord(raw.manifest)) {
    throw new ContentRulesError('"manifest" must be an object');
  }
  if (typeof raw.manifest.includeSha256 !== "boolean") {
    throw new ContentRulesError('"manifest.includeSha256" must be a boolean');
  }
  if (raw.manifest.sortBy !== "file") {
    throw new ContentRulesError('"manifest.sortBy" must be "file"');
  }
  const manifest: ManifestRules = {
    sortBy: "file",
    includeSha256: raw.manifest.includeSha256,
    schemaVersion: assertPositiveInteger(
      raw.manifest.schemaVersion,
      "manifest.schemaVersion",
    ),
  };

  const filename: FilenameRules = {
    extension,
    pattern,
    requiredGroups,
    forbiddenInGroups,
    yearGroup,
  };

  return {
    version,
    contentRoot,
    outputManifest,
    ignore,
    filename,
    content,
    manifest,
    filenameRegex,
    dateRegex,
  };
}

/** Load and validate a JSON rules file from disk. */
export function loadRules(configPath: string): CompiledContentRules {
  let text: string;
  try {
    text = readFileSync(configPath, "utf8");
  } catch (cause) {
    throw new ContentRulesError(`Cannot read rules file "${configPath}"`, {
      cause,
    });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new ContentRulesError(`Invalid JSON in rules file "${configPath}"`, {
      cause,
    });
  }

  return validateRules(parsed);
}

/** Default file-backed rules reader. */
export const fileRulesReader: RulesReader = {
  load: loadRules,
};

/** Resolve the content root relative to the project root. */
export function resolveContentRoot(
  projectRoot: string,
  rules: Pick<ContentRules, "contentRoot">,
): string {
  return isAbsolute(rules.contentRoot)
    ? resolve(rules.contentRoot)
    : resolve(projectRoot, rules.contentRoot);
}

function isIgnoredEntry(
  relativePath: string,
  rules: Pick<ContentRules, "ignore" | "filename">,
  isDirectory: boolean,
): boolean {
  const normalized = toPosixPath(relativePath).replace(/^\.\//, "");
  if (!isRelativePathSafe(normalized)) {
    return true;
  }

  const segments = normalized.split("/");
  if (rules.ignore.rootOnly && segments.length > (isDirectory ? 0 : 1)) {
    return true;
  }
  if (segments.some((segment) => rules.ignore.directories.includes(segment))) {
    return true;
  }
  const baseName = segments[segments.length - 1];
  if (rules.ignore.hiddenFiles && baseName.startsWith(".")) {
    return true;
  }
  if (rules.ignore.files.includes(baseName)) {
    return true;
  }
  if (
    !isDirectory &&
    !baseName.toLowerCase().endsWith(rules.filename.extension.toLowerCase())
  ) {
    return true;
  }
  return false;
}

/** Decide whether a directory should be skipped while walking recursively. */
export function isIgnoredDirectory(
  relativePath: string,
  rules: Pick<ContentRules, "ignore" | "filename">,
): boolean {
  return isIgnoredEntry(relativePath, rules, true);
}

/**
 * Decide whether a candidate entry is part of the content asset set.
 * `relativePath` is relative to the resolved content root.
 */
export function isIgnoredPath(
  relativePath: string,
  rules: Pick<ContentRules, "ignore" | "filename">,
): boolean {
  return isIgnoredEntry(relativePath, rules, false);
}

/** Resolve a path relative to the project root and ensure it stays inside it. */
export function resolveWithinProject(
  projectRoot: string,
  candidate: string,
): string {
  const root = resolve(projectRoot);
  const target = isAbsolute(candidate) ? resolve(candidate) : resolve(root, candidate);
  const rel = relative(root, target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new ContentRulesError(`Path "${candidate}" escapes project root`);
  }
  return target;
}
