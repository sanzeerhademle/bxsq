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

test("validateRules rejects malformed documents with descriptive errors", () => {
  assert.throws(() => validateRules(null), ContentRulesError);
  assert.throws(() => validateRules([]), ContentRulesError);

  const cases: Array<{ path: string; mutate: (r: Record<string, any>) => void }> = [
    { path: "version", mutate: (r) => { r.version = 0; } },
    { path: "contentRoot", mutate: (r) => { r.contentRoot = ""; } },
    { path: "ignore.directories", mutate: (r) => { r.ignore.directories = "src"; } },
    { path: "ignore.rootOnly", mutate: (r) => { r.ignore.rootOnly = "yes"; } },
    { path: "filename.extension", mutate: (r) => { r.filename.extension = "md"; } },
    { path: "filename.pattern", mutate: (r) => { r.filename.pattern = "("; } },
    {
      path: "filename.pattern",
      mutate: (r) => {
        r.filename.pattern = "^(?<file>.+)\\.md$";
      },
    },
    { path: "content.encoding", mutate: (r) => { r.content.encoding = "bogus"; } },
    { path: "content.datePattern", mutate: (r) => { r.content.datePattern = "没有分组"; } },
    { path: "content.maxTitleLength", mutate: (r) => { r.content.maxTitleLength = -1; } },
    { path: "manifest.sortBy", mutate: (r) => { r.manifest.sortBy = "title"; } },
    { path: "manifest.includeSha256", mutate: (r) => { r.manifest.includeSha256 = "true"; } },
  ];

  for (const { path, mutate } of cases) {
    const raw = cloneRules();
    mutate(raw);
    assert.throws(
      () => validateRules(raw),
      (error: unknown) =>
        error instanceof ContentRulesError &&
        error.message.includes(path),
      `expected validation error mentioning "${path}"`,
    );
  }
});
