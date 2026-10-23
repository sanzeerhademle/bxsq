/** Typed errors shared by every stage of the content inventory pipeline. */

export type ContentErrorCode =
  | "CONTENT_RULES_ERROR"
  | "CONTENT_SCAN_ERROR"
  | "CONTENT_PARSE_ERROR"
  | "CONTENT_WRITE_ERROR";

/** Base error for content inventory failures. */
