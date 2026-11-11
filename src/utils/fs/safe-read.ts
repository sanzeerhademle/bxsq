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

/** Resolve a candidate path and confirm it stays inside the given root. */
export function resolveSafeWithin(
  root: string,
  candidate: string,
): { ok: true; absolute: string } | { ok: false; message: string } {
  const base = resolve(root);
  const target = isAbsolute(candidate) ? resolve(candidate) : resolve(base, candidate);
  const rel = relative(base, target);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    return { ok: false, message: `Path "${candidate}" escapes root "${base}"` };
  }
  if (!isRelativePathSafe(rel.replace(/\\/g, "/")) && rel !== "") {
    return { ok: false, message: `Unsafe relative path "${candidate}"` };
  }
  return { ok: true, absolute: target };
}

/** Read a regular file without throwing, returning a typed degradation reason. */
export function safeReadFile(
  absolutePath: string,
  options: SafeReadOptions = {},
): SafeReadResult {
  try {
    const info = statSync(absolutePath);
    if (!info.isFile()) {
      return { ok: false, reason: "unreadable", message: `Not a regular file: ${absolutePath}` };
    }
    if (options.maxBytes !== undefined && info.size > options.maxBytes) {
      return {
        ok: false,
        reason: "too-large",
        message: `File exceeds ${options.maxBytes} bytes: ${absolutePath}`,
      };
    }
    return { ok: true, bytes: readFileSync(absolutePath) };
  } catch (error) {
    const reason = classifyReadError(error);
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      reason: reason ?? "unreadable",
      message: `${reason ?? "unreadable"}: ${message}`,
    };
  }
}

/** Decode bytes strictly as UTF-8; report BOM, replacement chars, and NUL bytes. */
export function decodeUtf8Strict(bytes: Buffer): {
  ok: true;
  text: string;
  hadBom: boolean;
} | {
  ok: false;
  reason: "invalid-utf8" | "nul-byte" | "replacement-char";
  message: string;
} {
  const hadBom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(hadBom ? bytes.subarray(3) : bytes);
  } catch (error) {
    return {
      ok: false,
      reason: "invalid-utf8",
      message: error instanceof Error ? error.message : "Invalid UTF-8 byte sequence",
    };
  }
  if (text.includes("\0")) {
    return { ok: false, reason: "nul-byte", message: "Text contains NUL byte" };
  }
  if (text.includes("\ufffd")) {
    return {
      ok: false,
      reason: "replacement-char",
      message: "Text contains Unicode replacement character",
    };
  }
  return { ok: true, text, hadBom };
}

/** Check whether a relative path is a valid safe file reference inside a root. */
export function isSafeRelativePath(candidate: string): boolean {
  if (!candidate || candidate.startsWith("#") || candidate.startsWith("?")) {
    return false;
  }
  const withoutFragment = candidate.split(/[?#]/, 1)[0] ?? "";
  if (!withoutFragment || withoutFragment.endsWith("/")) {
    return false;
  }
  return isRelativePathSafe(withoutFragment.replace(/\\/g, "/"));
}
