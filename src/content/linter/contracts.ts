/** Machine-readable contracts for the content completeness linter. */

export type Severity = "error" | "warning" | "info";

export type LintRuleCode =
  | "invalid-encoding"
  | "missing-file"
  | "unreadable-file"
  | "invalid-frontmatter"
  | "heading-level-jump"
  | "multiple-h1"
  | "broken-internal-link"
  | "missing-attachment"
  | "duplicate-slug";

export interface FrontmatterRules {
  required: boolean;
  requiredKeys: string[];
}

export interface HeadingRules {
  maxLevel: number;
  requireSingleH1: boolean;
  allowHtmlHeadings: boolean;
  maxSkipLevel: number;
}

export interface LinkRules {
  checkInternal: boolean;
  checkAttachments: boolean;
  allowedAttachmentExtensions: string[];
  allowExternal: boolean;
}

export interface DuplicateRules {
  checkSlug: boolean;
  slugSource: "stem" | "file";
}

export type LintSeverityMap = Record<LintRuleCode, Severity>;

export interface LintRules {
  version: number;
  schemaVersion: number;
  outputReport: string;
  encoding: BufferEncoding;
  maxFileBytes: number;
  frontmatter: FrontmatterRules;
  headings: HeadingRules;
  links: LinkRules;
  duplicates: DuplicateRules;
  severity: LintSeverityMap;
}

export interface LintIssue {
  code: LintRuleCode;
  severity: Severity;
  file: string;
  line: number | null;
  message: string;
  /** Referenced target for link/attachment issues, when applicable. */
  target?: string;
}

export interface LintFileStatus {
  file: string;
  status: "checked" | "degraded";
  bytes: number | null;
  sha256: string | null;
  slug: string | null;
  headingCount: number;
  internalLinkCount: number;
  attachmentCount: number;
  /** Degradation reason when status is "degraded". */
  reason?: "missing" | "unreadable" | "unsafe-path" | "too-large" | "invalid-encoding";
}

export interface LintSummary {
  filesTotal: number;
  filesChecked: number;
  filesDegraded: number;
  errors: number;
  warnings: number;
  info: number;
  byCode: Record<LintRuleCode, number>;
}

export interface ValidationReport {
  schemaVersion: number;
  rulesVersion: number;
  generatedAt: string;
  contentRoot: string;
  ok: boolean;
  summary: LintSummary;
  files: LintFileStatus[];
  issues: LintIssue[];
}

export interface LintOptions {
  projectRoot: string;
  configPath?: string;
  /** Explicit list of relative content files; defaults to discovery via rules. */
  files?: string[];
  now?: Date;
}

export const DEFAULT_LINT_CONFIG_PATH = "config/lint-rules.json";

/** Ordered list of issue codes for deterministic report aggregation. */
export const LINT_RULE_CODES: readonly LintRuleCode[] = [
  "invalid-encoding",
  "missing-file",
  "unreadable-file",
  "invalid-frontmatter",
  "heading-level-jump",
  "multiple-h1",
  "broken-internal-link",
  "missing-attachment",
  "duplicate-slug",
];
