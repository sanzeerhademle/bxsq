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
