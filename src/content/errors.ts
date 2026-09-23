/** Base error for content inventory failures. */
export class ContentInventoryError extends Error {
  readonly code: string;

  constructor(code: string, message: string, options?: { cause?: unknown }) {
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

/** Raised when a content asset cannot be parsed against the configured rules. */
export class ContentParseError extends ContentInventoryError {
  readonly fileName: string;

  constructor(fileName: string, message: string, options?: { cause?: unknown }) {
    super("CONTENT_PARSE_ERROR", `${fileName}: ${message}`, options);
    this.fileName = fileName;
  }
}
