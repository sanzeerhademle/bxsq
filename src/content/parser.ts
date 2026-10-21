/** Stage 2: read a single content file and extract its index entry. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ContentParseError } from "./errors.ts";
import type { CompiledContentRules } from "./rules.ts";

/** Metadata extracted from one Markdown content asset. */
export interface ContentEntry {
  file: string;
  title: string;
  column: string;
  topic: string;
  source: string;
  date: string;
  time: string | null;
  year: string | null;
  bytes: number;
  sha256: string | null;
}

export interface ParsedFileName {
  year: string | null;
  column: string;
  topic: string;
  source: string;
}

/** Validate that a YYYY-MM-DD string represents a real calendar date. */
export function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Apply the configured filename pattern to a single file name. */
export function parseFileName(
  fileName: string,
  rules: CompiledContentRules,
): ParsedFileName {
  rules.filenameRegex.lastIndex = 0;
  const match = rules.filenameRegex.exec(fileName);
  if (!match || !match.groups) {
    throw new ContentParseError(
      fileName,
      `does not match configured naming rule "${rules.filename.pattern}"`,
    );
  }

  const values: Record<string, string> = {};
  for (const group of rules.filename.requiredGroups) {
    const value = match.groups[group]?.trim() ?? "";
    if (!value) {
      throw new ContentParseError(fileName, `empty "${group}" segment`);
    }
    values[group] = value;
  }

  const year = match.groups[rules.filename.yearGroup]?.trim() || null;
  return {
    year,
    column: values.column,
    topic: values.topic,
    source: values.source,
  };
}

/** Extract the leading article title from the configured delimiter. */
export function extractTitle(
  text: string,
  fileName: string,
  rules: CompiledContentRules,
): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = rules.content.titleDelimiter;
  const title = (
    delimiter && firstLine.includes(delimiter)
      ? firstLine.slice(0, firstLine.indexOf(delimiter))
      : firstLine
  ).trim();

  if (!title) {
    throw new ContentParseError(fileName, "missing title on first line");
  }
  if (title.length > rules.content.maxTitleLength) {
    throw new ContentParseError(
      fileName,
      `title exceeds maxTitleLength (${rules.content.maxTitleLength})`,
    );
  }
  return title;
}

/** Extract and validate the update date from the article body. */
export function extractUpdateDate(
  text: string,
  fileName: string,
  rules: CompiledContentRules,
): { date: string; time: string | null } {
  rules.dateRegex.lastIndex = 0;
  const match = rules.dateRegex.exec(text);
  if (!match || !match.groups?.date) {
    throw new ContentParseError(fileName, "missing configured update date");
  }
  const date = match.groups.date.trim();
  if (!isValidIsoDate(date)) {
    throw new ContentParseError(fileName, `invalid calendar date "${date}"`);
  }
  const time = match.groups.time?.trim() || null;
  if (time && !/^\d{2}:\d{2}:\d{2}$/.test(time)) {
    throw new ContentParseError(fileName, `invalid update time "${time}"`);
  }
  return { date, time };
}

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
