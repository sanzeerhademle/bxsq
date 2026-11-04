/**
 * Unified error model for the content inventory pipeline.
 *
 * Every failure surfaced by configuration loading, validation, discovery,
 * parsing, or writing is represented by a `ContentInventoryError` subclass
 * carrying a stable machine-readable code, a Chinese user-facing message,
 * and an actionable remediation hint.
 */

/** Stable error codes used by the CLI and tests. */
export const ERROR_CODES = {
  CONFIG: "E_CONFIG",
  VALIDATION: "E_VALIDATION",
  IO: "E_IO",
  PARSE: "E_PARSE",
  PATH: "E_PATH",
  UNKNOWN: "E_UNKNOWN",
} as const;

export type InventoryErrorCode =
  (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/** Compatibility alias for legacy error codes used by earlier milestones. */
export const LEGACY_ERROR_CODES = {
  CONTENT_RULES_ERROR: ERROR_CODES.CONFIG,
  CONTENT_SCAN_ERROR: ERROR_CODES.IO,
  CONTENT_PARSE_ERROR: ERROR_CODES.PARSE,
  CONTENT_WRITE_ERROR: ERROR_CODES.IO,
} as const;

export type LegacyErrorCode = keyof typeof LEGACY_ERROR_CODES;

/** All codes that may appear on `InventoryError.code`. */
export type ErrorCode = InventoryErrorCode | LegacyErrorCode;

/** Stable process exit codes for the CLI. */
export const EXIT_CODES = {
  SUCCESS: 0,
  USAGE: 2,
  CONFIG: 3,
  VALIDATION: 4,
  IO: 5,
  PARSE: 6,
  PATH: 7,
  UNKNOWN: 1,
} as const;

export type InventoryExitCode =
  (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

export interface InventoryErrorOptions {
  cause?: unknown;
  hint?: string;
  detail?: string;
}

/** Base class of all inventory errors. */
export class InventoryError extends Error {
  readonly code: ErrorCode;
  readonly exitCode: InventoryExitCode;
  readonly hint: string;
  readonly detail?: string;
  readonly category: "config" | "validation" | "io" | "parse" | "path";

  constructor(
    code: ErrorCode,
    exitCode: InventoryExitCode,
    category: InventoryError["category"],
    message: string,
    hint: string,
    options?: InventoryErrorOptions,
  ) {
    const fullMessage = options?.detail
      ? `${message}：${options.detail}`
      : message;
    super(fullMessage, options?.cause ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.code = code;
    this.exitCode = exitCode;
    this.category = category;
    this.hint = hint;
    this.detail = options?.detail;
  }

  /** Format a single-line CLI diagnostic including the fix hint. */
  format(): string {
    return `[${this.code}] ${this.message}\n修复建议：${this.hint}`;
  }
}

/** Configuration file missing, unreadable, invalid JSON, or inconsistent. */
export class ConfigError extends InventoryError {
  constructor(message: string, options?: InventoryErrorOptions) {
    super(
      ERROR_CODES.CONFIG,
      EXIT_CODES.CONFIG,
      "config",
      message,
      "检查 config/content-rules.json 是否存在且为合法 JSON，或改用 --config 指定正确的配置文件。",
      options,
    );
  }
}

/** Boundary validation failed for a field, date, dictionary, or content asset. */
export class ValidationError extends InventoryError {
  readonly field?: string;
  readonly fileName?: string;

  constructor(
    message: string,
    options?: InventoryErrorOptions & { field?: string; fileName?: string },
  ) {
    super(
      ERROR_CODES.VALIDATION,
      EXIT_CODES.VALIDATION,
      "validation",
      message,
      "根据提示修正配置字段或内容文件，确保必填字段完整、日期合法且栏目/来源在词典中。",
      options,
    );
    this.field = options?.field;
    this.fileName = options?.fileName;
  }
}

/** Filesystem read/write failure. */
export class IoError extends InventoryError {
  constructor(message: string, options?: InventoryErrorOptions) {
    super(
      ERROR_CODES.IO,
      EXIT_CODES.IO,
      "io",
      message,
      "检查目录权限、磁盘空间与 --root 指定的项目根目录是否正确。",
      options,
    );
  }
}

/** A content file cannot be parsed according to the naming/body rules. */
export class ParseError extends InventoryError {
  readonly fileName: string;

  constructor(fileName: string, message: string, options?: InventoryErrorOptions) {
    super(
      ERROR_CODES.PARSE,
      EXIT_CODES.PARSE,
      "parse",
      `${fileName}：${message}`,
      "按「年份?栏目：主题-来源.md」重命名文件，首行写标题（可用 ✅ 分隔），正文包含「更新时间：YYYY-MM-DD HH:MM:SS」。",
      options,
    );
    this.fileName = fileName;
  }
}

/** Path traversal or escaped project boundary. */
export class PathEscapeError extends InventoryError {
  constructor(message: string, options?: InventoryErrorOptions) {
    super(
      ERROR_CODES.PATH,
      EXIT_CODES.PATH,
      "path",
      message,
      "改用项目根目录内的相对路径，避免 ..、绝对路径或盘符跳转。",
      options,
    );
  }
}

/** Map a legacy code to the unified error code. */
export function toUnifiedCode(code: string): InventoryErrorCode {
  if (code in LEGACY_ERROR_CODES) {
    return LEGACY_ERROR_CODES[code as LegacyErrorCode];
  }
  return (Object.values(ERROR_CODES) as readonly string[]).includes(code)
    ? (code as InventoryErrorCode)
    : ERROR_CODES.UNKNOWN;
}

/** Map a unified (or legacy) error code to its process exit code. */
export function exitCodeFor(code: string): InventoryExitCode {
  switch (toUnifiedCode(code)) {
    case ERROR_CODES.CONFIG:
      return EXIT_CODES.CONFIG;
    case ERROR_CODES.VALIDATION:
      return EXIT_CODES.VALIDATION;
    case ERROR_CODES.IO:
      return EXIT_CODES.IO;
    case ERROR_CODES.PARSE:
      return EXIT_CODES.PARSE;
    case ERROR_CODES.PATH:
      return EXIT_CODES.PATH;
    default:
      return EXIT_CODES.UNKNOWN;
  }
}

/** Convert an unknown thrown value into an InventoryError with a fix hint. */
export function toInventoryError(
  error: unknown,
  context: string,
  factory: (message: string, options: InventoryErrorOptions) => InventoryError,
): InventoryError {
  if (error instanceof InventoryError) {
    return error;
  }
  const detail = error instanceof Error ? error.message : String(error);
  return factory(context, { cause: error, detail });
}
