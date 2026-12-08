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

