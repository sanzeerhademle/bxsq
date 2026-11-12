/** Load and validate config/lint-rules.json with safe defaults. */
import { readFileSync } from "node:fs";
import { resolveWithinProject } from "../../core/rules.ts";
import { LINT_RULE_CODES, type LintRules, type LintSeverityMap } from "./contracts.ts";

const DEFAULT_SEVERITY: LintSeverityMap = {
  "invalid-encoding": "error",
  "missing-file": "error",
  "unreadable-file": "error",
  "invalid-frontmatter": "error",
  "heading-level-jump": "warning",
  "multiple-h1": "warning",
  "broken-internal-link": "error",
  "missing-attachment": "warning",
  "duplicate-slug": "warning",
};

export class LintRulesError extends Error {
  readonly code = "LINT_RULES_ERROR";

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertPositiveInteger(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new LintRulesError(`"${path}" must be a positive integer`);
  }
  return value;
}

function assertBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new LintRulesError(`"${path}" must be a boolean`);
  }
  return value;
}

function assertStringArray(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new LintRulesError(`"${path}" must be an array of strings`);
  }
  return [...value];
}

function assertSeverity(value: unknown, path: string): "error" | "warning" | "info" {
  if (value !== "error" && value !== "warning" && value !== "info") {
    throw new LintRulesError(`"${path}" must be "error", "warning", or "info"`);
  }
  return value;
}

/** Validate raw configuration data and fill optional defaults. */
