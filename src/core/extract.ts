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

/** Extract and validate the update date from the article body. */
export function extractUpdateDate(
  text: string,
  fileName: string,
  rules: Pick<CompiledContentRules, "dateRegex">,
): { date: string; time: string | null } {
  rules.dateRegex.lastIndex = 0;
  const match = rules.dateRegex.exec(text);
  if (!match || !match.groups?.date) {
    throw new ContentParseError(fileName, "missing configured update date");
  }
  const date = (match.groups.date ?? "").trim();
  if (!isValidIsoDate(date)) {
    throw new ContentParseError(fileName, `invalid calendar date "${date}"`);
  }
  const time = trimOrNull(match.groups.time);
  if (time && !isValidIsoTime(time)) {
    throw new ContentParseError(fileName, `invalid update time "${time}"`);
  }
  return { date, time };
}

/** Extract all body-level metadata in one call. */
export function extractDocumentMetadata(
  text: string,
  fileName: string,
  rules: Pick<CompiledContentRules, "content" | "dateRegex">,
): DocumentMetadata {
  const title = extractTitle(text, fileName, rules);
  const { date, time } = extractUpdateDate(text, fileName, rules);
  return { title, date, time };
}
