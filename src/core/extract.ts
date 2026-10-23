/** Metadata extraction from Markdown body text. */
import { ContentParseError } from "./errors.ts";
import type { CompiledContentRules, DocumentMetadata } from "./contracts.ts";
import {
  beforeDelimiter,
  firstLine,
  requireTrimmed,
  trimOrNull,
} from "../utils/text.ts";
import { isValidIsoDate, isValidIsoTime } from "../utils/validation.ts";

/** Extract the leading article title from the configured delimiter. */
export function extractTitle(
  text: string,
  fileName: string,
  rules: Pick<CompiledContentRules, "content">,
): string {
  const { titleDelimiter, maxTitleLength } = rules.content;
  const title = requireTrimmed(
    beforeDelimiter(firstLine(text), titleDelimiter),
    `${fileName}: missing title on first line`,
  );

  if (title.length > maxTitleLength) {
    throw new ContentParseError(
      fileName,
      `title exceeds maxTitleLength (${maxTitleLength})`,
    );
  }
  return title;
}
