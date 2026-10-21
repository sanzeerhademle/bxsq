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
export function buildManifest(
  projectRoot: string,
  discovery: DiscoveryResult,
  rules: CompiledContentRules,
  parser: Pick<ManifestBuilderDependencies, "parse">,
  now: Date = new Date(),
): ContentManifest {
  const entries: ContentEntry[] = discovery.files.map((file) =>
    parser.parse(discovery.contentRoot, file, rules),
  );
  if (rules.manifest.sortBy === "file") {
    entries.sort((a, b) => compareStrings(a.file, b.file));
  }

  return {
    schemaVersion: rules.manifest.schemaVersion,
    generatedAt: now.toISOString(),
    rulesVersion: rules.version,
    contentRoot: toPosixPath(relative(projectRoot, discovery.contentRoot)) || ".",
    total: entries.length,
    fields: [...MANIFEST_FIELDS],
    entries,
  };
}

export interface ManifestBuilderDependencies {
  parse: (
    contentRoot: string,
    relativeFileName: string,
    rules: CompiledContentRules,
  ) => ContentEntry;
}

/** Create a manifest builder with injectable parsing. */
export function createManifestBuilder(
  parser: ManifestBuilderDependencies,
): ManifestBuilder {
  return {
    build: (projectRoot, discovery, rules, now) =>
      buildManifest(projectRoot, discovery, rules, parser, now),
  };
}

/** Write the manifest to the configured path inside the project root. */
export function writeManifest(
  projectRoot: string,
  rules: CompiledContentRules,
  manifest: ContentManifest,
): string {
  const outputPath = resolveWithinProject(projectRoot, rules.outputManifest);
  try {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  } catch (cause) {
    throw toInventoryError(
      cause,
      (message, options) => new ContentWriteError(message, options),
      `Cannot write manifest "${outputPath}"`,
    );
  }
  return outputPath;
}

/** Writer implementation backed by the local filesystem. */
export const fsManifestWriter: ManifestWriter = {
  write: writeManifest,
};
