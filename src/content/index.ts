/** Public API of the content inventory and normalization pipeline. */
export {
  ContentInventoryError,
  ContentParseError,
  ContentRulesError,
  ContentScanError,
  ContentWriteError,
  toInventoryError,
} from "../core/errors.ts";
export { extractDocumentMetadata, extractTitle, extractUpdateDate } from "../core/extract.ts";
export { parseFileName, splitFileName } from "../core/file-names.ts";
export type { SplitFileName } from "../core/file-names.ts";
export {
  applySynonyms,
  buildSlug,
  DICTIONARY_FIELDS,
  normalizeField,
  validateConflictRules,
  validateNormalization,
} from "../core/normalization.ts";
export type {
  CompiledNormalizationRules,
  ConflictIssue,
  ConflictKind,
  ConflictReport,
  ConflictRules,
  ConflictSeverity,
  DictionaryField,
  NormalizationRules,
  NormalizedEntry,
  NormalizedField,
  SlugGroup,
  TitleConflictGroup,
} from "../core/normalization.ts";
export {
  fileRulesReader,
  isIgnoredDirectory,
  isIgnoredPath,
  loadRules,
  resolveContentRoot,
  resolveWithinProject,
  validateRules,
} from "../core/rules.ts";
export type {
  CompiledContentRules,
  ContentEntry,
  ContentExtractionRules,
  ContentManifest,
  ContentRules,
  DiscoveryResult,
  DocumentMetadata,
  FileNameMetadata,
  FilenameRules,
  IgnoreRules,
  InventoryOptions,
  ManifestRules,
} from "./rules.ts";
