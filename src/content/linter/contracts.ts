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
