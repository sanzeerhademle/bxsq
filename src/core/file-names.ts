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
