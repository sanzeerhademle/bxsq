import { readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { ContentRulesError } from "./errors.ts";

export interface IgnoreRules {
  rootOnly: boolean;
  directories: string[];
  files: string[];
  hiddenFiles: boolean;
}

export interface FilenameRules {
  extension: string;
  pattern: string;
  requiredGroups: string[];
  forbiddenInGroups: string[];
  yearGroup: string;
}

export interface ContentExtractionRules {
  encoding: BufferEncoding;
  datePattern: string;
  titleDelimiter: string;
  maxTitleLength: number;
}

export interface ManifestRules {
  sortBy: string;
  includeSha256: boolean;
  schemaVersion: number;
}

/** Validated, plain-data form of config/content-rules.json. */
export interface ContentRules {
  version: number;
  contentRoot: string;
  outputManifest: string;
  ignore: IgnoreRules;
  filename: FilenameRules;
  content: ContentExtractionRules;
  manifest: ManifestRules;
}

/** Runtime rules with compiled regular expressions. */
export interface CompiledContentRules extends ContentRules {
  filenameRegex: RegExp;
  dateRegex: RegExp;
}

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
