/** Core implementation of the verify, manifest, index, and diff commands. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { discoverContentFiles, loadRules } from "../core/rules.ts";
import { parseContentFile } from "../content/parser.ts";
import {
  buildManifest as buildContentManifest,
  DEFAULT_CONFIG_PATH,
  writeManifest as writeContentManifest,
} from "../content/inventory.ts";
import type {
  CompiledContentRules,
  ContentEntry,
  ContentManifest,
} from "../core/contracts.ts";
import { validateLintRules, type LintRules } from "../content/linter/rules.ts";
import { LINT_RULE_CODES, type LintIssue, type LintRuleCode } from "../content/linter/contracts.ts";
import {
  buildCatalog,
  findDuplicateIds,
  groupBySlug,
  resolveCanonicalTopic,
} from "../content/catalog.ts";
import { toPosixPath } from "../utils/text.ts";
import { resolveWithinProject } from "../core/rules.ts";
import type {
  CommandContext,
  DiffData,
  DiffOptions,
  IndexData,
  IndexOptions,
  ManifestCheckReport,
  ManifestData,
  ManifestOptions,
  VerifyData,
  VerifyReport,
} from "./contracts.ts";

const DEFAULT_LINT_CONFIG_PATH = "config/lint-rules.json";
const DEFAULT_CATALOG_PATH = "reports/content-index.json";

/** Load content rules from the explicit config path or the project default. */
export function loadProjectRules(context: CommandContext): CompiledContentRules {
  const configPath = resolveWithinProject(
    context.projectRoot,
    context.configPath ?? DEFAULT_CONFIG_PATH,
  );
  return loadRules(configPath);
}

function loadProjectLintRules(projectRoot: string): LintRules {
  return validateLintRules(
    JSON.parse(readFileSync(resolveWithinProject(projectRoot, DEFAULT_LINT_CONFIG_PATH), "utf8")),
  );
}

/** Resolve a path argument relative to the project root, safely. */
function resolveProjectPath(projectRoot: string, value: string): string {
  if (isAbsolute(value)) {
    const rel = relative(projectRoot, value);
    if (rel.startsWith("..") || rel === "") {
      throw new Error(`Path "${value}" is outside the project root`);
    }
    return resolve(value);
  }
  return resolveWithinProject(projectRoot, value);
}

/** Read a manifest JSON document with basic structural validation. */
function readManifestDocument(path: string): ContentManifest {
  if (!existsSync(path)) {
    throw new Error(`Manifest file not found: ${path}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (cause) {
    throw new Error(`Invalid JSON in manifest "${path}": ${(cause as Error).message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Manifest "${path}" must be a JSON object`);
  }
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.entries)) {
    throw new Error(`Manifest "${path}" is missing an "entries" array`);
  }
  return record as unknown as ContentManifest;
}

/** Compare two manifest entry sets field by field, ignoring generatedAt. */
export function compareManifests(
  left: ContentManifest,
  right: ContentManifest,
  leftLabel = "from",
  rightLabel = "to",
): DiffData {
  const COMPARE_FIELDS = [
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
  ] as const;

  const indexByFile = (manifest: ContentManifest): Map<string, ContentEntry> => {
    const map = new Map<string, ContentEntry>();
    for (const entry of manifest.entries) {
      if (entry && typeof entry.file === "string") {
        map.set(entry.file, entry);
      }
    }
    return map;
  };

  const before = indexByFile(left);
  const after = indexByFile(right);
  const added: string[] = [];
  const removed: string[] = [];
  const changed: Array<{ file: string; fields: string[] }> = [];
  let unchanged = 0;

  for (const file of [...before.keys()].sort()) {
    if (!after.has(file)) {
      removed.push(file);
    }
  }
  for (const file of [...after.keys()].sort()) {
    if (!before.has(file)) {
      added.push(file);
      continue;
    }
    const oldEntry = before.get(file) as ContentEntry;
    const newEntry = after.get(file) as ContentEntry;
    const fields = COMPARE_FIELDS.filter((field) => oldEntry[field] !== newEntry[field]);
    if (fields.length > 0) {
      changed.push({ file, fields: [...fields] });
    } else {
      unchanged += 1;
    }
  }

  return {
    from: leftLabel,
    to: rightLabel,
    added,
    removed,
    changed,
    unchanged,
    totalFrom: before.size,
    totalTo: after.size,
    hasChanges: added.length > 0 || removed.length > 0 || changed.length > 0,
  };
}

/** Check a persisted manifest against the current content files. */
export function checkManifestConsistency(
  context: CommandContext,
  rules: CompiledContentRules,
): ManifestCheckReport {
  const manifestPath = resolveWithinProject(context.projectRoot, rules.outputManifest);
  const schemaErrors: string[] = [];
  const expected = buildContentManifest(context.projectRoot, rules, context.now);
  if (!existsSync(manifestPath)) {
    return {
      ok: false,
      manifestPath: toPosixPath(relative(context.projectRoot, manifestPath)),
      expectedTotal: expected.total,
      actualTotal: 0,
      missing: expected.entries.map((entry) => entry.file),
      unexpected: [],
      changed: [],
      schemaErrors: ["manifest file is missing"],
    };
  }

  const actual = readManifestDocument(manifestPath);
  if (actual.schemaVersion !== expected.schemaVersion) {
    schemaErrors.push(
      `schemaVersion mismatch: expected ${expected.schemaVersion}, got ${String(actual.schemaVersion)}`,
    );
  }
  if (actual.rulesVersion !== expected.rulesVersion) {
    schemaErrors.push(
      `rulesVersion mismatch: expected ${expected.rulesVersion}, got ${String(actual.rulesVersion)}`,
    );
  }
  if (actual.contentRoot !== expected.contentRoot) {
    schemaErrors.push(
      `contentRoot mismatch: expected "${expected.contentRoot}", got "${String(actual.contentRoot)}"`,
    );
  }

  const diff = compareManifests(expected, actual, "current", "manifest");
  return {
    ok: schemaErrors.length === 0 && !diff.hasChanges,
    manifestPath: toPosixPath(relative(context.projectRoot, manifestPath)),
    expectedTotal: expected.total,
    actualTotal: actual.entries.length,
    missing: diff.removed,
    unexpected: diff.added,
    changed: diff.changed,
    schemaErrors,
  };
}
