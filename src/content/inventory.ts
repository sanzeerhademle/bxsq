import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { ContentInventoryError } from "./errors.ts";
import { parseContentFile } from "./parser.ts";
import {
  isIgnoredPath,
  loadRules,
  resolveContentRoot,
  resolveWithinProject,
  type CompiledContentRules,
} from "./rules.ts";

/** Manifest written to the configured output path. */
export interface ContentManifest {
  schemaVersion: number;
  generatedAt: string;
  rulesVersion: number;
  contentRoot: string;
  total: number;
  fields: string[];
  entries: ReturnType<typeof parseContentFile>[];
}

export interface InventoryOptions {
  projectRoot: string;
  configPath?: string;
  now?: Date;
}
