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
