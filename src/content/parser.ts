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
