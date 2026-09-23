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
