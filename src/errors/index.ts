/**
 * Unified error model for the content inventory pipeline.
 *
 * Every failure surfaced by configuration loading, validation, discovery,
 * parsing, or writing is represented by a `ContentInventoryError` subclass
 * carrying a stable machine-readable code, a Chinese user-facing message,
 * and an actionable remediation hint.
 */

/** Stable error codes used by the CLI and tests. */
export const ERROR_CODES = {
  CONFIG: "E_CONFIG",
  VALIDATION: "E_VALIDATION",
  IO: "E_IO",
  PARSE: "E_PARSE",
  PATH: "E_PATH",
  UNKNOWN: "E_UNKNOWN",
} as const;

export type InventoryErrorCode =
  (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** Compatibility alias for legacy error codes used by earlier milestones. */
export const LEGACY_ERROR_CODES = {
  CONTENT_RULES_ERROR: ERROR_CODES.CONFIG,
  CONTENT_SCAN_ERROR: ERROR_CODES.IO,
  CONTENT_PARSE_ERROR: ERROR_CODES.PARSE,
  CONTENT_WRITE_ERROR: ERROR_CODES.IO,
} as const;

export type LegacyErrorCode = keyof typeof LEGACY_ERROR_CODES;

/** All codes that may appear on `InventoryError.code`. */
export type ErrorCode = InventoryErrorCode | LegacyErrorCode;

/** Stable process exit codes for the CLI. */
export const EXIT_CODES = {
  SUCCESS: 0,
  USAGE: 2,
  CONFIG: 3,
  VALIDATION: 4,
  IO: 5,
  PARSE: 6,
  PATH: 7,
  UNKNOWN: 1,
} as const;
