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
export function parseCliArgs(argv: string[]): ParsedArgs {
  const result: ParsedArgs = {
    command: "verify",
    format: "text",
    help: false,
  };
  let commandSeen = false;
  let explicitFormat = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (VALUE_FLAGS.has(arg)) {
      const value = argv[++index];
      if (value === undefined || value === "" || value.startsWith("--")) {
        throw new CliUsageError(`Missing value for ${arg}`);
      }
      switch (arg) {
        case "--root":
        case "-r":
          result.root = value;
          break;
        case "--config":
        case "-c":
          result.config = value;
          break;
        case "--format":
        case "-f":
          if (!REPORT_FORMATS.includes(value as ReportFormat)) {
            throw new CliUsageError(`Unsupported format "${value}"; expected text or json`);
          }
          result.format = value as ReportFormat;
          explicitFormat = true;
          break;
        case "--from":
          result.from = value;
          break;
        case "--to":
          result.to = value;
          break;
      }
      continue;
    }

    if (BOOLEAN_FLAGS.has(arg)) {
      if (arg === "--help" || arg === "-h") {
        result.help = true;
      } else if (arg === "--check") {
        result.check = true;
      } else if (arg === "--write") {
        result.write = true;
      }
      continue;
    }

    if (!arg.startsWith("-") && !commandSeen && (COMMAND_NAMES as readonly string[]).includes(arg)) {
      result.command = arg as CommandName;
      commandSeen = true;
      continue;
    }

    throw new CliUsageError(`Unknown argument: ${arg}`);
  }

  if (result.command === "diff" && !explicitFormat) {
    result.format = "json";
  }
  return result;
}
