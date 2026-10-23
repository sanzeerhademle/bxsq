/** Typed errors shared by every stage of the content inventory pipeline. */

export type ContentErrorCode =
  | "CONTENT_RULES_ERROR"
  | "CONTENT_SCAN_ERROR"
  | "CONTENT_PARSE_ERROR"
  | "CONTENT_WRITE_ERROR";

/** Base error for content inventory failures. */
export class ContentInventoryError extends Error {
  readonly code: ContentErrorCode;

  constructor(
    code: ContentErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

/** Raised when config/content-rules.json is missing, malformed, or inconsistent. */
