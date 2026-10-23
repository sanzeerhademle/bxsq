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
export class ContentRulesError extends ContentInventoryError {
  constructor(message: string, options?: { cause?: unknown }) {
    super("CONTENT_RULES_ERROR", message, options);
  }
}

/** Raised when the content root cannot be read or walked. */
export class ContentScanError extends ContentInventoryError {
  constructor(message: string, options?: { cause?: unknown }) {
    super("CONTENT_SCAN_ERROR", message, options);
  }
}

/** Raised when a content asset cannot be parsed against the configured rules. */
export class ContentParseError extends ContentInventoryError {
  readonly fileName: string;

  constructor(fileName: string, message: string, options?: { cause?: unknown }) {
    super("CONTENT_PARSE_ERROR", `${fileName}: ${message}`, options);
    this.fileName = fileName;
  }
}

/** Raised when the generated index cannot be written to disk. */
export class ContentWriteError extends ContentInventoryError {
  constructor(message: string, options?: { cause?: unknown }) {
    super("CONTENT_WRITE_ERROR", message, options);
  }
}

/** Convert an unknown thrown value into a typed inventory error. */
export function toInventoryError(
  error: unknown,
  fallback: (message: string, options: { cause: unknown }) => ContentInventoryError,
  context: string,
): ContentInventoryError {
  if (error instanceof ContentInventoryError) {
    return error;
  }
  const message = error instanceof Error ? error.message : String(error);
  return fallback(`${context}: ${message}`, { cause: error });
}
