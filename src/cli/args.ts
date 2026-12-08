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

export const CLI_USAGE = [
  "Usage: node scripts/cli.ts <command> [options]",
  "",
  "Commands:",
  "  verify     Validate content structure, lint rules, and manifest consistency",
  "  manifest   Generate or check content-manifest.json",
  "  index      Build and inspect the normalized content catalog",
  "  diff       Compare two manifests (or current content vs a manifest)",
  "",
  "Options:",
  "  --root <dir>       Project root (default: repository root)",
  "  --config <path>    Content rules config path (default: config/content-rules.json)",
  "  --format <text|json>  Output format (default: text)",
  "  --check            verify/manifest: check manifest consistency without writing",
  "  --write            index: persist the normalized catalog report",
  "  --from <path>      diff: baseline manifest path",
  "  --to <path>        diff: target manifest path",
  "  --help, -h         Show this help text",
].join("\n");

const VALUE_FLAGS = new Set(["--root", "-r", "--config", "-c", "--format", "-f", "--from", "--to"]);
const BOOLEAN_FLAGS = new Set(["--check", "--write", "--help", "-h"]);

/** Parse command-line arguments into a validated command invocation. */
