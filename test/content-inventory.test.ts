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
