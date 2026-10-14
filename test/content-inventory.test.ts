import assert from "node:assert/strict";
import {
  execFileSync,
} from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  buildManifest,
  ContentInventoryError,
  discoverContentFiles,
  loadRules,
  runInventory,
  writeManifest,
} from "../src/content/index.ts";

const PROJECT_ROOT = resolve(".");
const rules = loadRules("config/content-rules.json");

const BODY_A = [
  "welcome彩票中心✅ 信誉平台",
  "更新时间：2026-09-24 12:12:51 作者甲",
].join("\n");
const BODY_B = [
  "u28彩票平台✅ 信誉平台",
  "更新时间：2026-09-24 13:00:00 作者乙",
].join("\n");

function withTempProject(fn: (root: string) => void): void {
  const root = mkdtempSync(join(tmpdir(), "bxsq-inventory-"));
  try {
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

function setupProject(root: string): void {
  mkdirSync(join(root, "config"), { recursive: true });
  writeFileSync(
    join(root, "config", "content-rules.json"),
    readFileSync(join(PROJECT_ROOT, "config", "content-rules.json"), "utf8"),
    "utf8",
  );
}

test("discoverContentFiles respects root-only boundary and ignore rules", () => {
  withTempProject((root) => {
    setupProject(root);
    writeFileSync(join(root, "2026必看清单：welcome彩吧-京东畅游.md"), BODY_A);
    writeFileSync(join(root, "README.md"), BODY_A);
    writeFileSync(join(root, ".hidden.md"), BODY_A);
    writeFileSync(join(root, "notes.txt"), BODY_A);
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "2026必看清单：welcome彩吧-京东畅游.md"), BODY_A);

    assert.deepEqual(discoverContentFiles(root, rules), [
      "2026必看清单：welcome彩吧-京东畅游.md",
    ]);
  });
});

test("discoverContentFiles walks nested directories when rootOnly is false", () => {
  const recursive = {
    ...rules,
    ignore: { ...rules.ignore, rootOnly: false },
  };
  withTempProject((root) => {
    setupProject(root);
    mkdirSync(join(root, "archive", "2026"), { recursive: true });
    writeFileSync(join(root, "archive", "2026", "快速读懂：welcome-凤凰县域.md"), BODY_A);
    writeFileSync(join(root, "README.md"), BODY_B);

    assert.deepEqual(discoverContentFiles(root, recursive), [
      "archive/2026/快速读懂：welcome-凤凰县域.md",
    ]);
  });
});

test("buildManifest sorts deterministically and populates metadata", () => {
  const now = new Date("2026-10-16T00:00:00.000Z");
  withTempProject((root) => {
    setupProject(root);
    writeFileSync(join(root, "2026必看清单：welcome彩吧-京东畅游.md"), BODY_A);
    writeFileSync(join(root, "快速读懂：u28-凤凰县域.md"), BODY_B);

    const manifest = buildManifest(root, rules, now);
    assert.equal(manifest.generatedAt, "2026-10-16T00:00:00.000Z");
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.rulesVersion, 1);
    assert.equal(manifest.contentRoot, ".");
    assert.equal(manifest.total, 2);
    assert.deepEqual(
      manifest.entries.map((entry) => entry.file),
      ["2026必看清单：welcome彩吧-京东畅游.md", "快速读懂：u28-凤凰县域.md"],
    );
    assert.equal(manifest.entries[0].title, "welcome彩票中心");
    assert.equal(manifest.entries[1].column, "快速读懂");
    assert.equal(manifest.entries[1].year, null);
    assert.equal(manifest.entries[1].time, "13:00:00");
  });
});

test("buildManifest fails with CONTENT_SCAN_ERROR for missing root", () => {
  const missingRules = {
    ...rules,
    contentRoot: "does-not-exist",
  };
  assert.throws(
    () => buildManifest(PROJECT_ROOT, missingRules),
    (error: unknown) =>
      error instanceof ContentInventoryError &&
      error.code === "CONTENT_SCAN_ERROR",
  );
});

test("buildManifest propagates parse errors for malformed content", () => {
  withTempProject((root) => {
    setupProject(root);
    writeFileSync(join(root, "2026必看清单：welcome彩吧-京东畅游.md"), "缺少日期和标题");
    assert.throws(
      () => buildManifest(root, rules),
      (error: unknown) =>
        error instanceof ContentInventoryError &&
        error.code === "CONTENT_PARSE_ERROR",
    );
  });
});

test("writeManifest writes UTF-8 JSON and rejects paths outside project", () => {
  withTempProject((root) => {
    setupProject(root);
    writeFileSync(join(root, "快速读懂：u28-凤凰县域.md"), BODY_B);
    const manifest = buildManifest(root, rules);
    const output = writeManifest(root, rules, manifest);
    assert.equal(output, join(root, "content-manifest.json"));
    const parsed = JSON.parse(readFileSync(output, "utf8"));
    assert.equal(parsed.total, 1);

    const escaped = {
      ...rules,
      outputManifest: "../outside.json",
    };
    assert.throws(
      () => writeManifest(root, escaped, manifest),
      ContentInventoryError,
    );
    assert.equal(existsSync(join(root, "..", "outside.json")), false);
  });
});

test("runInventory reads config and writes the manifest end-to-end", () => {
  withTempProject((root) => {
    setupProject(root);
    writeFileSync(join(root, "快速读懂：u28-凤凰县域.md"), BODY_B);
    const manifest = runInventory({
      projectRoot: root,
      now: new Date("2026-10-16T00:00:00.000Z"),
    });
    assert.equal(manifest.total, 1);
    assert.equal(manifest.entries[0].source, "凤凰县域");
    const written = JSON.parse(
      readFileSync(join(root, "content-manifest.json"), "utf8"),
    );
    assert.deepEqual(written, manifest);
  });
});

test("runInventory reports config errors with typed error codes", () => {
  withTempProject((root) => {
    assert.throws(
      () => runInventory({ projectRoot: root }),
      (error: unknown) =>
        error instanceof ContentInventoryError &&
        error.code === "CONTENT_RULES_ERROR",
    );
  });
});

test("inventory CLI generates manifest and fails gracefully on bad arguments", () => {
  const cli = join(PROJECT_ROOT, "scripts", "inventory-content", "inventory.ts");
  const output = execFileSync(process.execPath, [cli, "--help"], {
    encoding: "utf8",
  });
  assert.match(output, /Usage: node scripts\/inventory-content\/inventory\.ts/);

  withTempProject((root) => {
    setupProject(root);
    writeFileSync(join(root, "快速读懂：u28-凤凰县域.md"), BODY_B);
    const stdout = execFileSync(process.execPath, [cli, "--root", root], {
      encoding: "utf8",
    });
    assert.match(stdout, /Inventory complete: 1 entries/);
    assert.equal(
      JSON.parse(readFileSync(join(root, "content-manifest.json"), "utf8")).total,
      1,
    );
  });

  assert.throws(
    () =>
      execFileSync(process.execPath, [cli, "--unknown-flag"], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    (error: unknown) =>
      error instanceof Error &&
      (error as { status?: number }).status === 1 &&
      String((error as { stderr?: string }).stderr).includes("Unknown argument"),
  );
});
