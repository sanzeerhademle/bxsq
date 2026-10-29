/**
 * Core normalization contracts and dictionary compilation.
 *
 * Case folding, typo/synonym substitution, and per-field dictionaries are
 * driven by config/content-rules.json so lexicon updates require no code change.
 */
import { ContentRulesError } from "./errors.ts";
import type { ContentEntry } from "./contracts.ts";
import { compareStrings } from "../utils/text.ts";

/** Supported metadata fields that participate in normalization. */
export type NormalizedField = "column" | "source" | "topic" | "title" | "slug";

/** Fields that have a dedicated dictionary in the configuration. */
export type DictionaryField = "columns" | "sources" | "topics";

export const DICTIONARY_FIELDS: readonly DictionaryField[] = [
  "columns",
  "sources",
  "topics",
];

/** Raw normalization settings from the JSON rules file. */
export interface NormalizationRules {
  caseFold: boolean;
  synonyms: Record<string, string>;
  dictionaries: Record<DictionaryField, Record<string, string>>;
  unknownPolicy: "keep" | "warn" | "drop";
}

export interface CompiledNormalizationRules extends NormalizationRules {
  /** Longest-first synonym keys, case-folded when caseFold is enabled. */
  synonymKeys: string[];
  /** Case-folded dictionary lookup tables. */
  compiledDictionaries: Record<DictionaryField, Map<string, string>>;
  /** Combined vocabulary used to report unknown dictionary terms. */
  knownTerms: Set<string>;
}

/** Severity levels for content conflict findings. */
export type ConflictSeverity = "info" | "warning" | "error";

/** Conflict categories emitted by the detection stage. */
export type ConflictKind =
  | "duplicate_slug"
  | "conflict_title"
  | "anomalous_metadata"
  | "normalization_change"
  | "unknown_dictionary_term";

/** Configuration of severities for each conflict category. */
export interface ConflictRules {
  duplicateSlug: ConflictSeverity;
  conflictTitle: ConflictSeverity;
  anomalousMetadata: ConflictSeverity;
  normalizationChanges: ConflictSeverity;
  unknownDictionaryTerms: ConflictSeverity;
}

/** Single locatable finding in the conflict report. */
export interface ConflictIssue {
  kind: ConflictKind;
  severity: ConflictSeverity;
  file: string;
  field: string;
  message: string;
  raw?: string;
  normalized?: string;
  relatedFiles?: string[];
}

/** A group of files sharing the same normalized slug. */
export interface SlugGroup {
  slug: string;
  files: string[];
}

/** A group of files sharing a normalized title with differing semantics. */
export interface TitleConflictGroup {
  title: string;
  files: string[];
}

/** Normalized view of a single content entry. */
export interface NormalizedEntry {
  file: string;
  slug: string;
  column: string;
  source: string;
  topic: string;
  title: string;
  titleNormalized: string;
  year: string | null;
  date: string;
  normalizedFields: Partial<Record<NormalizedField, string>>;
  unknownTerms: Array<{ field: DictionaryField; value: string }>;
}

/** Complete report persisted to reports/content-conflicts.json. */
export interface ConflictReport {
  schemaVersion: number;
  generatedAt: string;
  rulesVersion: number;
  totalEntries: number;
  totalIssues: number;
  countsByKind: Record<ConflictKind, number>;
  countsBySeverity: Record<ConflictSeverity, number>;
  duplicateSlugs: SlugGroup[];
  conflictTitles: TitleConflictGroup[];
  issues: ConflictIssue[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertSeverity(value: unknown, path: string): ConflictSeverity {
  if (value !== "info" && value !== "warning" && value !== "error") {
    throw new ContentRulesError(
      `"${path}" must be "info", "warning", or "error"`,
    );
  }
  return value;
}

function assertDictionary(
  value: unknown,
  path: string,
): Record<string, string> {
  if (!isRecord(value)) {
    throw new ContentRulesError(`"${path}" must be an object`);
  }
  const result: Record<string, string> = {};
  for (const [key, target] of Object.entries(value)) {
    if (typeof target !== "string" || target.trim().length === 0) {
      throw new ContentRulesError(`"${path}.${key}" must be a non-empty string`);
    }
    if (key.trim().length === 0) {
      throw new ContentRulesError(`"${path}" contains an empty key`);
    }
    result[key] = target;
  }
  return result;
}

function foldKey(value: string, caseFold: boolean): string {
  return (caseFold ? value.toLowerCase() : value).trim();
}

/** Validate and compile normalization settings from a raw rules document. */
export function validateNormalization(raw: unknown): CompiledNormalizationRules {
  if (!isRecord(raw)) {
    throw new ContentRulesError('"normalization" must be an object');
  }
  if (typeof raw.caseFold !== "boolean") {
    throw new ContentRulesError('"normalization.caseFold" must be a boolean');
  }
  const caseFold = raw.caseFold;
  const synonyms = assertDictionary(raw.synonyms, "normalization.synonyms");
  for (const [key, target] of Object.entries(synonyms)) {
    if (foldKey(key, caseFold) === foldKey(target, caseFold)) {
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(synonyms, target)) {
      throw new ContentRulesError(
        `"normalization.synonyms.${key}" maps to unknown canonical form "${target}"`,
      );
    }
  }
  if (!isRecord(raw.dictionaries)) {
    throw new ContentRulesError('"normalization.dictionaries" must be an object');
  }
  const dictionaries = {} as Record<DictionaryField, Record<string, string>>;
  for (const field of DICTIONARY_FIELDS) {
    dictionaries[field] = assertDictionary(
      raw.dictionaries[field],
      `normalization.dictionaries.${field}`,
    );
  }
  const policy = raw.unknownPolicy;
  if (policy !== "keep" && policy !== "warn" && policy !== "drop") {
    throw new ContentRulesError(
      '"normalization.unknownPolicy" must be "keep", "warn", or "drop"',
    );
  }

  const compiledDictionaries = {} as Record<
    DictionaryField,
    Map<string, string>
  >;
  for (const field of DICTIONARY_FIELDS) {
    const map = new Map<string, string>();
    for (const [key, value] of Object.entries(dictionaries[field])) {
      map.set(foldKey(key, caseFold), value);
    }
    compiledDictionaries[field] = map;
  }
  const knownTerms = new Set<string>();
  for (const field of DICTIONARY_FIELDS) {
    for (const value of Object.values(dictionaries[field])) {
      knownTerms.add(foldKey(value, caseFold));
    }
  }
  const synonymKeys = Object.keys(synonyms)
    .sort((left, right) => compareStrings(right.length, left.length) || compareStrings(left, right))
    .map((key) => foldKey(key, caseFold));

  return {
    caseFold,
    synonyms,
    dictionaries,
    unknownPolicy: policy,
    synonymKeys,
    compiledDictionaries,
    knownTerms,
  };
}

/** Validate conflict severity settings from a raw rules document. */
export function validateConflictRules(raw: unknown): ConflictRules {
  if (!isRecord(raw)) {
    throw new ContentRulesError('"conflicts" must be an object');
  }
  return {
    duplicateSlug: assertSeverity(raw.duplicateSlug, "conflicts.duplicateSlug"),
    conflictTitle: assertSeverity(raw.conflictTitle, "conflicts.conflictTitle"),
    anomalousMetadata: assertSeverity(
      raw.anomalousMetadata,
      "conflicts.anomalousMetadata",
    ),
    normalizationChanges: assertSeverity(
      raw.normalizationChanges,
      "conflicts.normalizationChanges",
    ),
    unknownDictionaryTerms: assertSeverity(
      raw.unknownDictionaryTerms,
      "conflicts.unknownDictionaryTerms",
    ),
  };
}

/** Apply case folding and longest-first synonym substitution to a string. */
export function applySynonyms(
  value: string,
  rules: CompiledNormalizationRules,
): string {
  let text = (rules.caseFold ? value.toLowerCase() : value).trim();
  for (const key of rules.synonymKeys) {
    if (key.length > 0 && text.includes(key)) {
      text = text.split(key).join(rules.synonyms[key] ?? key);
    }
  }
  return text;
}

const FIELD_TO_DICTIONARY: Partial<Record<NormalizedField, DictionaryField>> = {
  column: "columns",
  source: "sources",
  topic: "topics",
};

/** Normalize a single metadata field through synonyms and its dictionary. */
export function normalizeField(
  value: string,
  field: NormalizedField,
  rules: CompiledNormalizationRules,
): { value: string; changed: boolean; unknown: boolean } {
  const folded = applySynonyms(value, rules);
  const dictionaryField = FIELD_TO_DICTIONARY[field];
  const map = dictionaryField ? rules.compiledDictionaries[dictionaryField] : null;
  const canonical = map?.get(foldKey(folded, rules.caseFold)) ?? folded;
  const unknown =
    dictionaryField !== undefined &&
    canonical === folded &&
    !rules.knownTerms.has(foldKey(folded, rules.caseFold));
  return {
    value: unknown && rules.unknownPolicy === "drop" ? "" : canonical,
    changed: canonical !== value,
    unknown,
  };
}

/** Build a canonical slug for duplicate detection from a filename stem. */
export function buildSlug(
  stem: string,
  rules: CompiledNormalizationRules,
): string {
  return applySynonyms(stem, rules).replace(/\s+/g, "").trim();
}
