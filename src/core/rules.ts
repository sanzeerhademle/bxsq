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
