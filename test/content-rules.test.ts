import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import test from "node:test";
import {
  ContentRulesError,
  isIgnoredPath,
  loadRules,
  resolveContentRoot,
  resolveWithinProject,
  validateRules,
} from "../src/content/index.ts";

const DEFAULT_CONFIG = "config/content-rules.json";

function loadProjectRules(): ReturnType<typeof loadRules> {
  return loadRules(DEFAULT_CONFIG);
}

function cloneRules(): Record<string, unknown> {
  return JSON.parse(readFileSync(DEFAULT_CONFIG, "utf8")) as Record<
    string,
    unknown
  >;
}

