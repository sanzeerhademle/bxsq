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
