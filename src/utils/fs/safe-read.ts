/** Safe, diagnostic filesystem primitives for the content quality linter. */
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { isRelativePathSafe } from "../validation.ts";

/** Outcome of a guarded read; never throws for missing or unreadable files. */
export type SafeReadResult =
  | { ok: true; bytes: Buffer }
  | { ok: false; reason: "missing" | "unreadable" | "unsafe-path" | "too-large"; message: string };

export interface SafeReadOptions {
  /** Cap on the number of bytes read; oversized files are safely skipped. */
  maxBytes?: number;
}

/** Map a Node.js filesystem error code to a degraded-read reason. */
export function classifyReadError(error: unknown): SafeReadResult["reason"] | null {
  if (!(error instanceof Error)) {
    return null;
  }
  const code = (error as NodeJS.ErrnoException).code;
  if (code === "ENOENT" || code === "ENOTDIR") {
    return "missing";
  }
  if (code === "EACCES" || code === "EPERM" || code === "EISDIR" || code === "ELOOP") {
    return "unreadable";
  }
  return null;
}
