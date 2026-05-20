/**
 * release-dry-run.js
 *
 * Prints the fully resolved release identity, expected paths, and enabled
 * attribution layers for a given profile WITHOUT modifying any files.
 *
 * Use this to preview what a release run will produce before committing to it.
 * Safe to run at any time — read-only.
 *
 * Usage:
 *   node scripts/release-dry-run.js [--profile=<name>] [--bump]
 *
 * Options:
 *   --profile=<name>   Export profile to preview (default: digital)
 *   --bump             Preview with the NEXT build number (does not persist)
 */

"use strict";

const fs   = require("fs");
const path = require("path");

const {
  resolveReleaseIdentity,
  resolveReleaseDir,
  loadReleaseConfig,
  readBuildCounter,
  incrementBuildCounter,
  formatBuildNumber,
} = require("./release-identity");

const EXPORT_CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");

function loadExportConfig() {
  try {
    return JSON.parse(fs.readFileSync(EXPORT_CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

function exists(p) {
  return fs.existsSync(p) ? "[EXISTS]" : "[MISSING]";
}

function pad(label, value, width) {
  return `  ${label.padEnd(width || 24)}${value}`;
}

(async () => {
  const args       = process.argv.slice(2);
  const profileArg = args.find((a) => a.startsWith("--profile="));
  const previewBump = args.includes("--bump");
  const profile    = profileArg ? profileArg.split("=")[1] : "digital";

  const config      = loadReleaseConfig();
  const releasesDir = path.resolve(process.cwd(), config.releasesDir || "releases");
  const exportConfig = loadExportConfig();
  const exportDir   = path.join(process.cwd(), exportConfig.outputDir || "exports");
  const exportFile  = exportConfig.outputFile || "book.pdf";

  // Resolve identity — optionally preview with next build number (dry, not persisted)
  let identity;
  if (previewBump) {
    const nextBuild = incrementBuildCounter(true); // dry run
    identity = resolveReleaseIdentity(profile, { buildNumber: nextBuild });
  } else {
    identity = resolveReleaseIdentity(profile);
  }

  // Resolve expected paths
  const expectedPdf      = path.join(exportDir, exportFile);
  const releaseBase      = resolveReleaseDir(identity.semanticVersion, profile, releasesDir);
  const expectedManifest = path.join(releaseBase, "manifests", "release-manifest.json");
  const expectedChecksum = path.join(
    releaseBase, "checksums",
    `${path.basename(exportFile, ".pdf")}.sha256`
  );
  const expectedSummary  = path.join(releaseBase, "manifests", "release-summary.txt");

  const SEP  = "═".repeat(62);
  const LINE = "─".repeat(62);

  console.log("\n" + SEP);
  console.log(`  DRY RUN — Release Identity Preview${previewBump ? " (with --bump)" : ""}`);
  console.log("  No files will be created or modified.");
  console.log(SEP + "\n");

  // Identity block
  console.log(pad("Release ID:",           identity.releaseId));
  console.log(pad("Version:",              identity.semanticVersion));
  console.log(pad("Profile:",              `${identity.exportProfile}  (${identity.profileLabel})`));
  console.log(pad("Channel:",              identity.releaseChannel));
  console.log(pad("Build number:",         `${identity.buildNumber}${previewBump ? "  (next — not yet saved)" : "  (current)"}`));
  console.log(pad("Provenance seed:",      `${identity.provenanceSeed}  (deterministic from release ID)`));
  console.log(pad("Manifest schema:",      config.manifestSchemaVersion      || "1.0"));
  console.log(pad("Attribution strategy:", config.attributionStrategyVersion || "1.0"));

  // Paths block
  console.log("\n" + LINE);
  console.log("  Paths");
  console.log(LINE + "\n");
  console.log(pad("Expected PDF:",       `${path.relative(process.cwd(), expectedPdf).padEnd(48)} ${exists(expectedPdf)}`));
  console.log(pad("Release root:",       path.relative(process.cwd(), releaseBase)));
  console.log(pad("Expected manifest:",  `${path.relative(process.cwd(), expectedManifest).padEnd(48)} ${exists(expectedManifest)}`));
  console.log(pad("Expected checksum:",  `${path.relative(process.cwd(), expectedChecksum).padEnd(48)} ${exists(expectedChecksum)}`));
  console.log(pad("Expected summary:",   `${path.relative(process.cwd(), expectedSummary).padEnd(48)} ${exists(expectedSummary)}`));

  // Attribution layers block
  console.log("\n" + LINE);
  console.log("  Attribution Layers");
  console.log(LINE + "\n");
  const layers = identity.enabledLayers || {};
  for (const [k, v] of Object.entries(layers)) {
    console.log(pad(`${k}:`, v ? "enabled" : "disabled"));
  }
  console.log(pad("Visibility policy:",   identity.visibilityPolicy));
  console.log(pad("Provenance strategy:", config.provenanceSeedStrategy || "deterministic"));

  console.log("\n" + SEP + "\n");
})();
