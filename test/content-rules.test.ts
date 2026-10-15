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

test("loadRules reports missing and invalid JSON files", () => {
  withTempDir((dir) => {
    assert.throws(
      () => loadRules(join(dir, "missing.json")),
      (error: unknown) =>
        error instanceof ContentRulesError &&
        error.message.includes("Cannot read rules file"),
    );
    const broken = join(dir, "broken.json");
    writeFileSync(broken, "{ bad json", "utf8");
    assert.throws(
      () => loadRules(broken),
      (error: unknown) =>
        error instanceof ContentRulesError &&
        error.message.includes("Invalid JSON"),
    );
  });
});

test("isIgnoredPath enforces root-only, ignore lists, hidden files, and extension", () => {
  const rules = loadProjectRules();
  assert.equal(isIgnoredPath("2026必看清单：welcome彩吧-京东畅游.md", rules), false);
  assert.equal(isIgnoredPath("src/content/2026必看清单：welcome彩吧-京东畅游.md", rules), true);
  assert.equal(isIgnoredPath(".hidden.md", rules), true);
  assert.equal(isIgnoredPath("README.md", rules), true);
  assert.equal(isIgnoredPath("CHANGELOG.md", rules), true);
  assert.equal(isIgnoredPath("content-manifest.json", rules), true);
  assert.equal(isIgnoredPath("notes.txt", rules), true);
  assert.equal(isIgnoredPath("../escape.md", rules), true);
  assert.equal(isIgnoredPath("/absolute.md", rules), true);
  assert.equal(isIgnoredPath("config/a.md", rules), true);
});

test("isIgnoredPath supports recursive mode and custom ignore lists", () => {
  const rules = loadProjectRules();
  const recursive = {
    ...rules,
    ignore: { ...rules.ignore, rootOnly: false, directories: ["src"] },
  };
  assert.equal(isIgnoredPath("archive/2026必看清单：welcome彩吧-京东畅游.md", recursive), false);
  assert.equal(isIgnoredPath("src/content/a.md", recursive), true);
});

test("resolveContentRoot and resolveWithinProject guard path escapes", () => {
  const rules = loadProjectRules();
  assert.equal(resolveContentRoot("C:/project", rules), "C:/project");
  assert.equal(resolveWithinProject("C:/project", "content-manifest.json"), "C:/project/content-manifest.json");
  assert.equal(resolveWithinProject("C:/project", "C:/project/config/a.json"), "C:/project/config/a.json");
  assert.throws(
    () => resolveWithinProject("C:/project", "../outside.json"),
    ContentRulesError,
  );
  assert.throws(
    () => resolveWithinProject("C:/project", "C:/elsewhere/out.json"),
    ContentRulesError,
  );
});

test("resolveWithinProject rejects sibling-prefix paths", () => {
  withTempDir((dir) => {
    const project = join(dir, "project");
    mkdirSync(project);
    assert.throws(
      () => resolveWithinProject(project, join(dir, "project-evil", "out.json")),
      ContentRulesError,
    );
  });
});
