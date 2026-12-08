/** Argument parsing for the four stable CLI commands. */
import { COMMAND_NAMES, REPORT_FORMATS, type CommandName, type ReportFormat } from "./contracts.ts";

export interface ParsedArgs {
  command: CommandName;
  format: ReportFormat;
  root?: string;
  config?: string;
  check?: boolean;
  write?: boolean;
  from?: string;
  to?: string;
  help: boolean;
}

export class CliUsageError extends Error {
  readonly code = "E_USAGE";
  readonly exitCode = 2;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

