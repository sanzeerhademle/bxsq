/** Stage 2: read a single content file and extract its index entry. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ContentParseError } from "../core/errors.ts";
import type {
  CompiledContentRules,
  ContentEntry,
  EntryParser,
} from "../core/contracts.ts";
import { parseFileName } from "../core/file-names.ts";
import { extractDocumentMetadata } from "../core/extract.ts";

/** Read and parse a content file into a manifest entry. */
export function parseContentFile(
  contentRoot: string,
  relativeFileName: string,
  rules: CompiledContentRules,
): ContentEntry {
  const absolutePath = join(contentRoot, relativeFileName);
  let raw: Buffer;
  try {
    raw = readFileSync(absolutePath);
  } catch (cause) {
    throw new ContentParseError(
      relativeFileName,
      "cannot read content file",
      { cause },
    );
  }

  const text = raw.toString(rules.content.encoding);
  const nameMeta = parseFileName(relativeFileName, rules);
  const title = extractTitle(text, relativeFileName, rules);
  const { date, time } = extractUpdateDate(text, relativeFileName, rules);

  return {
    file: relativeFileName,
    title,
    column: nameMeta.column,
    topic: nameMeta.topic,
    source: nameMeta.source,
    date,
    time,
    year: nameMeta.year,
    bytes: raw.byteLength,
    sha256: rules.manifest.includeSha256
      ? createHash("sha256").update(raw).digest("hex")
      : null,
  };
}
