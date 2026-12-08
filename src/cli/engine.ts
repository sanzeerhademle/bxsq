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

/** Validate content bodies against lint rules and collect structured issues. */
export function runContentValidation(
  context: CommandContext,
  rules: CompiledContentRules,
): VerifyReport {
  const lintRules = loadProjectLintRules(context.projectRoot);
  const projectRoot = context.projectRoot;
  const contentRoot = resolveWithinProject(projectRoot, rules.contentRoot);
  const files = discoverContentFiles(contentRoot, rules);
  const issues: LintIssue[] = [];
  let filesChecked = 0;
  const byCode = Object.fromEntries(LINT_RULE_CODES.map((code) => [code, 0])) as Record<
    LintRuleCode,
    number
  >;

  const addIssue = (
    code: LintRuleCode,
    file: string,
    line: number | null,
    message: string,
  ): void => {
    const severity = lintRules.severity[code] ?? "error";
    issues.push({ code, severity, file, line, message });
    byCode[code] = (byCode[code] ?? 0) + 1;
  };

  for (const file of files) {
    const absolute = resolve(contentRoot, file);
    let text: string;
    let bytes: Buffer;
    try {
      bytes = readFileSync(absolute);
    } catch (cause) {
      addIssue("unreadable-file", file, null, `Cannot read file: ${(cause as Error).message}`);
      continue;
    }
    if (bytes.length > lintRules.maxFileBytes) {
      addIssue("unreadable-file", file, null, `File exceeds ${lintRules.maxFileBytes} bytes`);
      continue;
    }
    let decoded: string;
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (cause) {
      addIssue("invalid-encoding", file, null, `Invalid UTF-8: ${(cause as Error).message}`);
      continue;
    }
    filesChecked += 1;
    if (decoded.includes("\0")) {
      addIssue("invalid-encoding", file, null, "Text contains NUL byte");
    }

    const lines = decoded.split(/\r?\n/);
    const headings = lines
      .map((line, index) => ({ line, number: index + 1 }))
      .filter(({ line }) => /^#{1,6}\s+/.test(line));
    const h1 = headings.filter(({ line }) => /^#\s+/.test(line));
    if (lintRules.headings.requireSingleH1 && h1.length !== 1) {
      addIssue("multiple-h1", file, h1[1]?.number ?? null, `Expected exactly one H1, found ${h1.length}`);
    }
    let previousLevel = 0;
    for (const { line, number } of headings) {
      const match = /^(#{1,6})\s+/.exec(line);
      const level = match ? match[1].length : 0;
      if (level > lintRules.headings.maxLevel) {
        addIssue("heading-level-jump", file, number, `Heading level ${level} exceeds max ${lintRules.headings.maxLevel}`);
      }
      if (previousLevel > 0 && level - previousLevel > lintRules.headings.maxSkipLevel) {
        addIssue("heading-level-jump", file, number, `Heading jumps from level ${previousLevel} to ${level}`);
      }
      previousLevel = level;
    }

    if (lintRules.frontmatter.required) {
      const hasFrontmatter = lines[0]?.trim() === "---";
      if (!hasFrontmatter) {
        addIssue("invalid-frontmatter", file, 1, "Missing YAML frontmatter block");
      } else {
        const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
        const block = end > 0 ? lines.slice(1, end).join("\n") : "";
        for (const key of lintRules.frontmatter.requiredKeys) {
          if (!new RegExp(`^${key}\\s*:`, "m").test(block)) {
            addIssue("invalid-frontmatter", file, 1, `Missing frontmatter key "${key}"`);
          }
        }
      }
    }

    if (lintRules.links.checkInternal) {
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        for (const match of line.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
          const target = match[1].trim();
          if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) {
            continue;
          }
          const withoutFragment = target.split(/[?#]/, 1)[0] ?? "";
          if (!withoutFragment || withoutFragment.endsWith("/")) {
            continue;
          }
          const candidate = resolve(dirname(absolute), withoutFragment);
          const rel = relative(projectRoot, candidate);
          if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
            addIssue("broken-internal-link", file, index + 1, `Link escapes project root: ${target}`);
            continue;
          }
          if (!existsSync(candidate)) {
            const isAttachment = /\.(png|jpe?g|gif|webp|svg|pdf|zip|txt|json)$/i.test(withoutFragment);
            const code: LintRuleCode =
              isAttachment && lintRules.links.checkAttachments
                ? "missing-attachment"
                : "broken-internal-link";
            addIssue(code, file, index + 1, `Missing link target: ${target}`);
          }
        }
      }
    }
  }

  if (lintRules.duplicates.checkSlug) {
    const groups = groupBySlug(files, rules);
    for (const group of groups) {
      if (group.files.length > 1) {
        for (const file of group.files) {
          addIssue("duplicate-slug", file, null, `Duplicate slug "${group.slug}"`);
        }
      }
    }
  }

  // Ensure all configured rule codes are represented in the summary even when unused.
  for (const code of LINT_RULE_CODES) {
    byCode[code] ??= 0;
  }
  const errors = issues.filter((issue) => issue.severity === "error").length;
  const warnings = issues.filter((issue) => issue.severity === "warning").length;
  const info = issues.filter((issue) => issue.severity === "info").length;

  return {
    schemaVersion: lintRules.schemaVersion,
    generatedAt: context.now.toISOString(),
    rulesVersion: rules.version,
    ok: errors === 0,
    filesTotal: files.length,
    filesChecked,
    issues: issues.length,
    errors,
    warnings,
    info,
    byCode,
    details: issues,
  };
}

/** `verify` command: content validation plus manifest consistency. */
export function runVerify(context: CommandContext): VerifyData {
  const rules = loadProjectRules(context);
  const verify = runContentValidation(context, rules);
  const manifest = checkManifestConsistency(context, rules);
  return { verify, manifest };
}

/** `manifest` command: regenerate or check content-manifest.json. */
export function runManifest(context: CommandContext, options: ManifestOptions = {}): ManifestData {
  const rules = loadProjectRules(context);
  if (options.check) {
    const check = checkManifestConsistency(context, rules);
    return {
      total: check.expectedTotal,
      manifestPath: check.manifestPath,
      check,
    };
  }
  const manifest = buildContentManifest(context.projectRoot, rules, context.now);
  const manifestPath = writeContentManifest(context.projectRoot, rules, manifest);
  return {
    total: manifest.total,
    manifestPath: toPosixPath(relative(context.projectRoot, manifestPath)),
    generatedAt: manifest.generatedAt,
  };
}

/** `index` command: build the normalized catalog and optionally write it. */
export function runIndex(context: CommandContext, options: IndexOptions = {}): IndexData {
  const rules = loadProjectRules(context);
  const manifest = buildContentManifest(context.projectRoot, rules, context.now);
  const catalog = buildCatalog(manifest.entries, rules.normalization);
  const duplicateGroups = findDuplicateIds(catalog);
  const columns = new Map<string, number>();
  const topics = new Map<string, number>();

  for (const entry of catalog.entries) {
    const canonicalColumn = resolveCanonicalTopic(entry.column, "columns", rules.normalization);
    const canonicalTopic = resolveCanonicalTopic(entry.topic, "topics", rules.normalization);
    columns.set(canonicalColumn, (columns.get(canonicalColumn) ?? 0) + 1);
    topics.set(canonicalTopic, (topics.get(canonicalTopic) ?? 0) + 1);
  }

  let outputPath: string | undefined;
  if (options.write) {
    const absolute = resolveWithinProject(context.projectRoot, DEFAULT_CATALOG_PATH);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(
      absolute,
      `${JSON.stringify(
        {
          schemaVersion: 1,
          generatedAt: context.now.toISOString(),
          rulesVersion: rules.version,
          total: catalog.entries.length,
          columns: [...columns.entries()]
            .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
            .map(([name, count]) => ({ name, count })),
          topics: [...topics.entries()]
            .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
            .map(([slug, count]) => ({ slug, count })),
          duplicateIds: duplicateGroups,
          entries: catalog.entries,
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    outputPath = toPosixPath(relative(context.projectRoot, absolute));
  }

  return {
    total: catalog.entries.length,
    canonicalColumns: columns.size,
    canonicalTopics: topics.size,
    duplicateIds: duplicateGroups.length,
    duplicateGroups: duplicateGroups.map((group) => ({
      id: group.id,
      files: group.files,
    })),
    columns: [...columns.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([name, count]) => ({ name, count })),
    topics: [...topics.entries()]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([slug, count]) => ({ slug, count })),
    outputPath,
  };
}

/** `diff` command: compare two manifests, or current content against a manifest. */
export function runDiff(context: CommandContext, options: DiffOptions): DiffData {
  const rules = loadProjectRules(context);
  const baselinePath = resolveProjectPath(context.projectRoot, options.from);
  const baseline = readManifestDocument(baselinePath);
  const targetPath = options.to
    ? resolveProjectPath(context.projectRoot, options.to)
    : undefined;
  const target = targetPath
    ? readManifestDocument(targetPath)
    : buildContentManifest(context.projectRoot, rules, context.now);

  return compareManifests(
    baseline,
    target,
    toPosixPath(relative(context.projectRoot, baselinePath)),
    targetPath
      ? toPosixPath(relative(context.projectRoot, targetPath))
      : "<current-content>",
  );
}
