/**
 * Input/output contracts for the content inventory pipeline.
 *
 * Each stage depends only on the interfaces declared here, not on the
 * concrete implementation of another stage. This keeps discovery, parsing,
 * metadata extraction, and index writing independently testable.
 */

/** Named capture groups extracted from a content file name. */
export interface FileNameMetadata {
  year: string | null;
  column: string;
  topic: string;
  source: string;
}

/** Metadata extracted from the Markdown body of a content file. */
export interface DocumentMetadata {
  /** Leading article title, with the configured delimiter removed. */
  title: string;
  /** Validated calendar date in YYYY-MM-DD form. */
  date: string;
  /** Wall-clock update time in HH:MM:SS form, when present. */
  time: string | null;
}

/** A single row of the generated content index. */
