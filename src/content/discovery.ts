/** Stage 1: discover eligible content files under the resolved content root. */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ContentScanError, toInventoryError } from "../core/errors.ts";
import type {
  CompiledContentRules,
  DiscoveryResult,
  FileDiscoverer,
} from "../core/contracts.ts";
import {
  isIgnoredDirectory,
  isIgnoredPath,
  resolveContentRoot,
} from "../core/rules.ts";
import { splitFileName } from "../core/file-names.ts";
import { compareStrings, toPosixPath } from "../utils/text.ts";
