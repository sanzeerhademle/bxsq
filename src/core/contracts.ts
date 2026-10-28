/**
 * Input/output contracts for the content inventory pipeline.
 *
 * Each stage depends only on the interfaces declared here, not on the
 * concrete implementation of another stage. This keeps discovery, parsing,
 * metadata extraction, and index writing independently testable.
 */

/** Named capture groups extracted from a content file name. */
export interface FileNameMetadata {
  year: string | null;
  column: string;
  topic: string;
  source: string;
}

/** Metadata extracted from the Markdown body of a content file. */
export interface DocumentMetadata {
  /** Leading article title, with the configured delimiter removed. */
  title: string;
  /** Validated calendar date in YYYY-MM-DD form. */
  date: string;
  /** Wall-clock update time in HH:MM:SS form, when present. */
  time: string | null;
}

/** A single row of the generated content index. */
export interface ContentEntry extends FileNameMetadata, DocumentMetadata {
  /** POSIX-style path relative to the resolved content root. */
  file: string;
  /** Raw byte length of the source file. */
  bytes: number;
  /** SHA-256 hex digest, or null when disabled in the rules. */
  sha256: string | null;
}

/** Plain-data representation of the rules document. */
export interface ContentRules {
  version: number;
  contentRoot: string;
  outputManifest: string;
  outputConflicts: string;
  ignore: IgnoreRules;
  filename: FilenameRules;
  content: ContentExtractionRules;
  normalization: CompiledNormalizationRules;
  conflicts: ConflictRules;
  manifest: ManifestRules;
}

export interface IgnoreRules {
  rootOnly: boolean;
  directories: string[];
  files: string[];
  hiddenFiles: boolean;
}

export interface FilenameRules {
  extension: string;
  pattern: string;
  requiredGroups: string[];
  forbiddenInGroups: string[];
  yearGroup: string;
}

export interface ContentExtractionRules {
  encoding: BufferEncoding;
  datePattern: string;
  titleDelimiter: string;
  maxTitleLength: number;
}

export interface ManifestRules {
  sortBy: string;
  includeSha256: boolean;
  schemaVersion: number;
}

/** Rules with compiled regular expressions ready for runtime use. */
export interface CompiledContentRules extends ContentRules {
  filenameRegex: RegExp;
  dateRegex: RegExp;
}

/** Output of the file discovery stage. */
export interface DiscoveryResult {
  contentRoot: string;
  files: string[];
}

/** Complete generated index document. */
export interface ContentManifest {
  schemaVersion: number;
  generatedAt: string;
  rulesVersion: number;
  contentRoot: string;
  total: number;
  fields: readonly string[];
  entries: ContentEntry[];
}

/** Input contract for the end-to-end inventory runner. */
export interface InventoryOptions {
  projectRoot: string;
  configPath?: string;
  now?: Date;
}

/** Contract for reading a rules document (injectable for tests). */
export interface RulesReader {
  load(configPath: string): CompiledContentRules;
}

/** Contract for walking the content root (injectable for tests). */
export interface FileDiscoverer {
  discover(contentRoot: string, rules: CompiledContentRules): DiscoveryResult;
}

/** Contract for turning one relative file path into an index entry. */
export interface EntryParser {
  parse(
    contentRoot: string,
    relativeFileName: string,
    rules: CompiledContentRules,
  ): ContentEntry;
}

/** Contract for assembling entries into a manifest. */
export interface ManifestBuilder {
  build(
    projectRoot: string,
    discovery: DiscoveryResult,
    rules: CompiledContentRules,
    now: Date,
  ): ContentManifest;
}

/** Contract for persisting a manifest. */
export interface ManifestWriter {
  write(
    projectRoot: string,
    rules: CompiledContentRules,
    manifest: ContentManifest,
  ): string;
}

/** Field order used by every generated manifest. */
export const MANIFEST_FIELDS: readonly string[] = [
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
];
