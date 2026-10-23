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
