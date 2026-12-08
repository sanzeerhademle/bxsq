/** Stable contracts for the four CLI commands and their text/JSON reports. */

export type CommandName = "verify" | "manifest" | "index" | "diff";

export type ReportFormat = "text" | "json";

export type CommandStatus = "ok" | "error";

export interface CommandContext {
  /** Absolute path to the project root. */
  projectRoot: string;
  /** Explicit config path relative to projectRoot, when supplied. */
  configPath?: string;
  /** Selected output format. */
  format: ReportFormat;
  /** Deterministic timestamp used by reports that include one. */
  now: Date;
}

export interface CommandSuccess<T extends CommandName, D> {
  command: T;
  status: "ok";
  format: ReportFormat;
  data: D;
}

export interface CommandFailure<T extends CommandName> {
  command: T;
  status: "error";
  format: ReportFormat;
  error: {
    code: string;
    message: string;
    hint?: string;
    exitCode: number;
  };
}

export type CommandResult<T extends CommandName, D> =
  | CommandSuccess<T, D>
  | CommandFailure<T>;

/** Summary of structural and content validation for the `verify` command. */
export interface VerifyReport {
  schemaVersion: number;
  generatedAt: string;
  rulesVersion: number;
  ok: boolean;
  filesTotal: number;
  filesChecked: number;
  issues: number;
  errors: number;
  warnings: number;
  info: number;
  byCode: Record<string, number>;
  details: Array<{
    code: string;
    severity: string;
    file: string;
    line: number | null;
    message: string;
  }>;
}

/** Manifest consistency check result for `verify` and `manifest --check`. */
export interface ManifestCheckReport {
  ok: boolean;
  manifestPath: string;
  expectedTotal: number;
  actualTotal: number;
  missing: string[];
  unexpected: string[];
  changed: Array<{
    file: string;
    fields: string[];
  }>;
  schemaErrors: string[];
}

/** Extended data returned by `verify`. */
export interface VerifyData {
  verify: VerifyReport;
  manifest: ManifestCheckReport;
}

/** Data returned by `manifest` (generation or consistency check). */
export interface ManifestData {
  total: number;
  manifestPath: string;
  generatedAt?: string;
  check?: ManifestCheckReport;
}

/** Data returned by `index` (normalized catalog). */
