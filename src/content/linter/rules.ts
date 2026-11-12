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

