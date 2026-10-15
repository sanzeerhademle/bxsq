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
