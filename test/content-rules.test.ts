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

function withTempDir(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "bxsq-rules-"));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("config/content-rules.json validates and compiles required patterns", () => {
  const rules = loadProjectRules();
  assert.equal(rules.version, 1);
  assert.equal(rules.contentRoot, ".");
  assert.equal(rules.outputManifest, "content-manifest.json");
  assert.equal(rules.ignore.rootOnly, true);
  assert.match(rules.filenameRegex.source, /\(\?<column>/);
  assert.match(rules.dateRegex.source, /\(\?<date>/);
  assert.equal(rules.content.encoding, "utf8");
});
