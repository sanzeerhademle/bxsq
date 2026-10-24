/**
 * Filename splitting and named-group extraction.
 *
 * Both discovery (extension filtering) and parsing (capture groups) share the
 * same splitting rules so a file accepted by one stage is understood by the
 * other.
 */
import { ContentParseError } from "./errors.ts";
import type { CompiledContentRules, FileNameMetadata } from "./contracts.ts";
import { normalizeRelativePath, toPosixPath, trimOrNull } from "../utils/text.ts";

export interface SplitFileName {
  /** POSIX-normalized path relative to the content root. */
  relativePath: string;
  /** Last path segment, including its extension. */
  baseName: string;
  /** Leading segment path without the last separator, or "". */
  directory: string;
  /** Base name without the configured extension. */
  stem: string;
  /** Lowercased extension including the leading dot. */
  extension: string;
}

/** Split a relative content path into directory, base name, stem, and extension. */
export function splitFileName(
  relativePath: string,
  requiredExtension: string,
): SplitFileName {
  const normalized = normalizeRelativePath(relativePath);
  const segments = normalized.split("/");
  const baseName = segments[segments.length - 1] ?? "";
  const directory = segments.slice(0, -1).join("/");
  const expected = requiredExtension.toLowerCase();
  const hasExtension = baseName.toLowerCase().endsWith(expected);
  const stem = hasExtension
    ? baseName.slice(0, baseName.length - expected.length)
    : baseName;

  return {
    relativePath: toPosixPath(normalized),
    baseName,
    directory,
    stem,
    extension: hasExtension ? expected : "",
  };
}

/** Check that extracted capture groups obey the configured character rules. */
function assertAllowedCharacters(
  fileName: string,
  groupName: string,
  value: string,
  forbidden: readonly string[],
): void {
  for (const pattern of forbidden) {
    if (pattern && new RegExp(pattern).test(value)) {
      throw new ContentParseError(
        fileName,
        `forbidden character in "${groupName}" segment`,
      );
    }
  }
}

/** Apply the configured filename pattern to a single file name. */
export function parseFileName(
  fileName: string,
  rules: Pick<CompiledContentRules, "filename" | "filenameRegex">,
): FileNameMetadata {
  const { filename, filenameRegex } = rules;
  const split = splitFileName(fileName, filename.extension);
  if (split.extension === "") {
    throw new ContentParseError(
      fileName,
      `does not have configured extension "${filename.extension}"`,
    );
  }

  filenameRegex.lastIndex = 0;
  const match = filenameRegex.exec(split.baseName);
  if (!match || !match.groups) {
    throw new ContentParseError(
      fileName,
      `does not match configured naming rule "${filename.pattern}"`,
    );
  }

  const values: Record<string, string> = {};
  for (const group of filename.requiredGroups) {
    const value = (match.groups[group] ?? "").trim();
    if (!value) {
      throw new ContentParseError(fileName, `empty "${group}" segment`);
    }
    assertAllowedCharacters(
      fileName,
      group,
      value,
      filename.forbiddenInGroups,
    );
    values[group] = value;
  }

  const year = trimOrNull(match.groups[filename.yearGroup]);
  return {
    year,
    column: values.column,
    topic: values.topic,
    source: values.source,
  };
}
