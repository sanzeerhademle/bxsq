import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  ContentParseError,
  extractTitle,
  extractUpdateDate,
  isValidIsoDate,
  loadRules,
  parseContentFile,
  parseFileName,
} from "../src/content/index.ts";

const rules = loadRules("config/content-rules.json");

const SAMPLE_BODY = [
  "welcome彩票中心✅ 信誉平台：６６ＲＹ．ＶＩＰ",
  "",
  "正文内容",
  "",
  "更新时间：2026-09-24 12:12:51 錦博URNFROC海德",
].join("\n");

function withFixture(
  fileName: string,
  body: string,
  fn: (contentRoot: string) => void,
): void {
  const root = mkdtempSync(join(tmpdir(), "bxsq-parse-"));
  try {
    writeFileSync(join(root, fileName), body, "utf8");
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("isValidIsoDate checks calendar validity including leap years", () => {
  assert.equal(isValidIsoDate("2026-09-24"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("2026-04-31"), false);
  assert.equal(isValidIsoDate("2026-9-24"), false);
  assert.equal(isValidIsoDate("not-a-date"), false);
});

test("parseFileName extracts column, topic, source, and optional year", () => {
  assert.deepEqual(
    parseFileName("2026必看清单：welcome彩吧-京东畅游.md", rules),
    {
      year: "2026",
      column: "必看清单",
      topic: "welcome彩吧",
      source: "京东畅游",
    },
  );
  assert.deepEqual(
    parseFileName("快速读懂：welcome彩票中心官网登录入口-凤凰县域.md", rules),
    {
      year: null,
      column: "快速读懂",
      topic: "welcome彩票中心官网登录入口",
      source: "凤凰县域",
    },
  );
});

test("parseFileName reports unmatched and empty segments", () => {
  assert.throws(
    () => parseFileName("random-file.md", rules),
    (error: unknown) =>
      error instanceof ContentParseError && error.fileName === "random-file.md",
  );
  assert.throws(
    () => parseFileName("2026：welcome彩吧-京东畅游.md", rules),
    (error: unknown) =>
      error instanceof ContentParseError && error.message.includes("column"),
  );
});

test("extractTitle strips delimiter suffix and enforces bounds", () => {
  assert.equal(extractTitle(SAMPLE_BODY, "a.md", rules), "welcome彩票中心");
  assert.equal(extractTitle("纯标题\n正文", "a.md", rules), "纯标题");
  assert.throws(
    () => extractTitle("✅ 信誉平台", "a.md", rules),
    ContentParseError,
  );
  assert.throws(
    () => extractTitle(`${"长".repeat(201)}✅ 平台`, "a.md", rules),
    (error: unknown) =>
      error instanceof ContentParseError &&
      error.message.includes("maxTitleLength"),
  );
});

test("extractUpdateDate validates date and time formats", () => {
  assert.deepEqual(extractUpdateDate(SAMPLE_BODY, "a.md", rules), {
    date: "2026-09-24",
    time: "12:12:51",
  });
  assert.deepEqual(
    extractUpdateDate("更新时间：2026-09-24", "a.md", rules),
    { date: "2026-09-24", time: null },
  );
  assert.throws(
    () => extractUpdateDate("没有日期", "a.md", rules),
    (error: unknown) =>
      error instanceof ContentParseError &&
      error.message.includes("missing configured update date"),
  );
  assert.throws(
    () => extractUpdateDate("更新时间：2026-02-30 12:00:00", "a.md", rules),
    (error: unknown) =>
      error instanceof ContentParseError && error.message.includes("invalid calendar date"),
  );
  assert.throws(
    () => extractUpdateDate("更新时间：2026-09-24 99:99:99", "a.md", rules),
    (error: unknown) =>
      error instanceof ContentParseError && error.message.includes("invalid update time"),
  );
});

test("parseContentFile builds full entry with deterministic sha256", () => {
  const fileName = "2026必看清单：welcome彩吧-京东畅游.md";
  withFixture(fileName, SAMPLE_BODY, (root) => {
    const entry = parseContentFile(root, fileName, rules);
    assert.equal(entry.file, fileName);
    assert.equal(entry.title, "welcome彩票中心");
    assert.equal(entry.column, "必看清单");
    assert.equal(entry.topic, "welcome彩吧");
    assert.equal(entry.source, "京东畅游");
    assert.equal(entry.date, "2026-09-24");
    assert.equal(entry.time, "12:12:51");
    assert.equal(entry.year, "2026");
    assert.equal(entry.bytes, Buffer.byteLength(SAMPLE_BODY, "utf8"));
    assert.match(entry.sha256 ?? "", /^[0-9a-f]{64}$/);
    assert.equal(
      entry.sha256,
      parseContentFile(root, fileName, rules).sha256,
    );
  });
});

test("parseContentFile omits sha256 when disabled in config", () => {
  const noHash = {
    ...rules,
    manifest: { ...rules.manifest, includeSha256: false },
  };
  const fileName = "2026必看清单：welcome彩吧-京东畅游.md";
  withFixture(fileName, SAMPLE_BODY, (root) => {
    assert.equal(parseContentFile(root, fileName, noHash).sha256, null);
  });
});

test("parseContentFile surfaces missing files as ContentParseError", () => {
  const root = mkdtempSync(join(tmpdir(), "bxsq-missing-"));
  try {
    assert.throws(
      () =>
        parseContentFile(
          root,
          "2026必看清单：welcome彩吧-京东畅游.md",
          rules,
        ),
      (error: unknown) =>
        error instanceof ContentParseError &&
        error.message.includes("cannot read content file"),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("parseContentFile handles CRLF line endings", () => {
  const fileName = "2026必看清单：welcome彩吧-京东畅游.md";
  withFixture(fileName, SAMPLE_BODY.replace(/\n/g, "\r\n"), (root) => {
    assert.equal(parseContentFile(root, fileName, rules).title, "welcome彩票中心");
  });
});
