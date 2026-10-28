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

