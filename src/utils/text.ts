/**
 * Shared string and path normalization helpers.
 *
 * All modules use these helpers instead of ad-hoc splitting, trimming, or
 * backslash replacement so that Windows and POSIX inputs behave identically.
 */

/** Normalize a path separator to POSIX "/" for manifests and ignore checks. */
export function toPosixPath(value: string): string {
  return value.replace(/\\/g, "/");
}

/** Collapse a POSIX path by removing "./" prefixes and trailing slashes. */
export function normalizeRelativePath(value: string): string {
  const normalized = toPosixPath(value).replace(/^\.\//, "").replace(/\/+$/, "");
  return normalized;
}

/** Trim a value and return null when it is empty or undefined. */
export function trimOrNull(value: string | undefined | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Trim a value and throw a caller-supplied message when it is missing. */
export function requireTrimmed(
  value: string | undefined | null,
  message: string,
): string {
  const trimmed = trimOrNull(value);
  if (trimmed === null) {
    throw new Error(message);
  }
  return trimmed;
}

/** Deterministic, locale-independent string comparison. */
export function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Extract the first line of a text block, independent of CRLF/LF endings. */
export function firstLine(text: string): string {
  return text.split(/\r?\n/, 1)[0] ?? "";
}

/** Split a string at the first occurrence of a delimiter and return the left side. */
export function beforeDelimiter(text: string, delimiter: string): string {
  if (!delimiter) {
    return text;
  }
  const index = text.indexOf(delimiter);
  return index === -1 ? text : text.slice(0, index);
}
