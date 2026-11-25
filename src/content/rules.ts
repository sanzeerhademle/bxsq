/** Configuration loading, validation, and normalization rule compilation. */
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
  ContentExtractionRules,
  ContentRules,
  FilenameRules,
  IgnoreRules,
  ManifestRules,
  RulesReader,
} from "../core/contracts.ts";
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
