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
export function validateLintRules(raw: unknown): LintRules {
  if (!isRecord(raw)) {
    throw new LintRulesError("Lint rules document must be a JSON object");
  }

  const version = assertPositiveInteger(raw.version, "version");
  const schemaVersion = assertPositiveInteger(raw.schemaVersion, "schemaVersion");
  const outputReport = raw.outputReport;
  if (typeof outputReport !== "string" || outputReport.length === 0) {
    throw new LintRulesError('"outputReport" must be a non-empty string');
  }
  const encoding = raw.encoding ?? "utf8";
  if (typeof encoding !== "string" || !Buffer.isEncoding(encoding)) {
    throw new LintRulesError('"encoding" must be a supported BufferEncoding');
  }
  if (encoding.toLowerCase().replace("-", "") !== "utf8") {
    throw new LintRulesError('"encoding" must be "utf8" for strict UTF-8 validation');
  }
  const maxFileBytes = assertPositiveInteger(raw.maxFileBytes, "maxFileBytes");

  const fm = isRecord(raw.frontmatter) ? raw.frontmatter : {};
  const frontmatter = {
    required: fm.required === undefined ? false : assertBoolean(fm.required, "frontmatter.required"),
    requiredKeys: fm.requiredKeys === undefined
      ? []
      : assertStringArray(fm.requiredKeys, "frontmatter.requiredKeys"),
  };

  const hd = isRecord(raw.headings) ? raw.headings : {};
  const headings = {
    maxLevel: hd.maxLevel === undefined ? 6 : assertPositiveInteger(hd.maxLevel, "headings.maxLevel"),
    requireSingleH1: hd.requireSingleH1 === undefined
      ? false
      : assertBoolean(hd.requireSingleH1, "headings.requireSingleH1"),
    allowHtmlHeadings: hd.allowHtmlHeadings === undefined
      ? true
      : assertBoolean(hd.allowHtmlHeadings, "headings.allowHtmlHeadings"),
    maxSkipLevel: hd.maxSkipLevel === undefined
      ? 1
      : assertPositiveInteger(hd.maxSkipLevel, "headings.maxSkipLevel"),
  };

  const lk = isRecord(raw.links) ? raw.links : {};
  const links = {
    checkInternal: lk.checkInternal === undefined ? true : assertBoolean(lk.checkInternal, "links.checkInternal"),
    checkAttachments: lk.checkAttachments === undefined
      ? true
      : assertBoolean(lk.checkAttachments, "links.checkAttachments"),
    allowedAttachmentExtensions: lk.allowedAttachmentExtensions === undefined
      ? [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".pdf", ".zip", ".txt", ".json"]
      : assertStringArray(lk.allowedAttachmentExtensions, "links.allowedAttachmentExtensions")
          .map((ext) => ext.toLowerCase()),
    allowExternal: lk.allowExternal === undefined ? true : assertBoolean(lk.allowExternal, "links.allowExternal"),
  };

  const dp = isRecord(raw.duplicates) ? raw.duplicates : {};
  const slugSource = dp.slugSource ?? "stem";
  if (slugSource !== "stem" && slugSource !== "file") {
    throw new LintRulesError('"duplicates.slugSource" must be "stem" or "file"');
  }
  const duplicates = {
    checkSlug: dp.checkSlug === undefined ? true : assertBoolean(dp.checkSlug, "duplicates.checkSlug"),
    slugSource,
  };

  const rawSeverity = isRecord(raw.severity) ? raw.severity : {};
  const severity = { ...DEFAULT_SEVERITY };
  for (const code of LINT_RULE_CODES) {
    if (rawSeverity[code] !== undefined) {
      severity[code] = assertSeverity(rawSeverity[code], `severity.${code}`);
    }
  }

  return {
    version,
    schemaVersion,
    outputReport,
    encoding: encoding as BufferEncoding,
    maxFileBytes,
    frontmatter,
    headings,
    links,
    duplicates,
    severity,
  };
}

/** Load and validate a lint rules JSON file from disk. */
export function loadLintRules(configPath: string): LintRules {
  let text: string;
  try {
    text = readFileSync(configPath, "utf8");
  } catch (cause) {
    throw new LintRulesError(`Cannot read lint rules file "${configPath}"`, { cause });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new LintRulesError(`Invalid JSON in lint rules file "${configPath}"`, { cause });
  }
  return validateLintRules(parsed);
}

/** Resolve the report output path inside the project boundary. */
export function resolveReportPath(projectRoot: string, rules: LintRules): string {
  return resolveWithinProject(projectRoot, rules.outputReport);
}
