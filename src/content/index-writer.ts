/** Stage 3: assemble discovered entries into an index and persist it. */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";
import { ContentWriteError, toInventoryError } from "../core/errors.ts";
import {
  MANIFEST_FIELDS,
  type CompiledContentRules,
  type ContentEntry,
  type ContentManifest,
  type DiscoveryResult,
  type ManifestBuilder,
  type ManifestWriter,
} from "../core/contracts.ts";
import { resolveWithinProject } from "../core/rules.ts";
import { compareStrings, toPosixPath } from "../utils/text.ts";

/** Parse every discovered file into a deterministic manifest. */
