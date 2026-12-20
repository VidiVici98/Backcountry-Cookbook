/**
 * generate-release-manifest.js
 *
 * Generates a release manifest and checksum file for an exported PDF artifact.
 *
 * The manifest captures a machine-readable snapshot of release identity,
 * artifact integrity, pipeline tool versions, and attribution configuration
 * at the moment of export. It is the canonical provenance record for a release.
 *
 * Usage:
 *   node scripts/generate-release-manifest.js [options]
 *
 * Options:
 *   --profile=<name>    Export profile (default: digital)
 *   --input=<path>      Path to the exported PDF (default: resolved from export config)
 *   --output=<dir>      Override output directory for manifest + checksums
 *   --bump              Increment build counter before generating manifest
 *
 * Output:
 *   releases/v{version}/{profile}/manifests/release-manifest.json
 *   releases/v{version}/{profile}/checksums/{pdfname}.sha256
 */

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { PDFDocument } = require("pdf-lib");

const {
  resolveReleaseIdentity,
  resolveReleaseDir,
  ensureDir,
  loadReleaseConfig,
  incrementBuildCounter,
  writeSummaryFile,
} = require("./release-identity");

const EXPORT_CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");
const METADATA_CONFIG_FILE = path.join(__dirname, "..", "config", "pdf-metadata.json");

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function computeSHA256File(filePath) {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

/**
 * Compute a combined SHA-256 checksum of the core source files that define
 * the rendering pipeline (app.js, styles.css, index.html). This serves as
 * a lightweight "source fingerprint" in the manifest.
 */
function computeSourceChecksum() {
  const root = path.join(__dirname, "..");
  const sourceFiles = ["app.js", "styles.css", "index.html"].map((f) => path.join(root, f));
  const hash = crypto.createHash("sha256");
  for (const f of sourceFiles) {
    if (fs.existsSync(f)) {
      hash.update(fs.readFileSync(f));
    }
  }
  return hash.digest("hex");
}

function loadExportConfig() {
  try {
    return JSON.parse(fs.readFileSync(EXPORT_CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

function loadMetadataConfig() {
  try {
    return JSON.parse(fs.readFileSync(METADATA_CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

function getRendererVersion() {
  const pkgPath = path.join(__dirname, "..", "package.json");
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    return pkg.version || "unknown";
  } catch {
    return "unknown";
  }
}

function getGitCommitHash() {
  const result = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: process.cwd(),
    stdio: "pipe",
  });
  if (result.error || result.status !== 0) return null;
  const hash = (result.stdout || "").toString("utf8").trim();
  return hash || null;
}

/**
 * Read tool version strings from package.json devDependencies.
 * Returns a plain object suitable for inclusion in the manifest.
 */
function getToolVersions() {
  const pkgPath = path.join(__dirname, "..", "package.json");
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const dev = pkg.devDependencies || {};
    return {
      node:       process.version,
      "pdf-lib":  dev["pdf-lib"]   || "unknown",
      playwright: dev["playwright"] || "unknown",
    };
  } catch {
    return { node: process.version };
  }
}

function resolveMetadataSnapshot(metaConfig, profile) {
  const book = metaConfig.book || {};
  const base = metaConfig.pdf || {};
  const profileData = ((metaConfig.profiles || {})[profile]) || {};
  const keywords = (profileData.keywords && profileData.keywords.length > 0)
    ? profileData.keywords
    : (base.keywords || []);

  return {
    title: profileData.title || base.title || book.title || "",
    author: base.author || book.author || "",
    subject: profileData.subject || base.subject || "",
    keywords,
    creator: base.creator || "",
    producer: base.producer || "",
    language: book.language || "",
    displayTitle: base.displayTitle !== false,
  };
}

/**
 * Attempt to read the page count from a PDF file using pdf-lib.
 * Returns null on any failure — page count is informational only.
 */
async function readPageCount(pdfPath) {
  try {
    const pdfBytes = fs.readFileSync(pdfPath);
    const pdfDoc   = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    return pdfDoc.getPageCount();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

(async () => {
  const args       = process.argv.slice(2);
  const profileArg = args.find((a) => a.startsWith("--profile="));
  const inputArg   = args.find((a) => a.startsWith("--input="));
  const outputArg  = args.find((a) => a.startsWith("--output="));
  const bump       = args.includes("--bump");

  const profile = profileArg ? profileArg.split("=")[1] : "digital";

  // Optionally increment build counter before resolving identity
  if (bump) {
    const next = incrementBuildCounter();
    console.log(`Build counter incremented to: ${next}`);
  }

  const identity    = resolveReleaseIdentity(profile);
  const config      = loadReleaseConfig();
  const exportConfig = loadExportConfig();
  const metadataConfig = loadMetadataConfig();
  const releasesDir = path.resolve(process.cwd(), config.releasesDir || "releases");

  // --- Resolve input PDF path ---
  let inputFile;
  if (inputArg) {
    inputFile = path.resolve(inputArg.split("=")[1]);
  } else {
    const exportDir     = path.join(process.cwd(), exportConfig.outputDir || "exports");
    const exportFile    = exportConfig.outputFile || "book.pdf";
    inputFile = path.join(exportDir, exportFile);
  }

  if (!fs.existsSync(inputFile)) {
    console.error(`Input PDF not found: ${inputFile}`);
    console.error("Run the export pipeline first, then generate the manifest.");
    process.exit(1);
  }

  // --- Compute checksums ---
  const outputHash = computeSHA256File(inputFile);
  const sourceHash = computeSourceChecksum();
  const pdfStats   = fs.statSync(inputFile);
  const pageCount  = await readPageCount(inputFile);
  const timestamp  = new Date().toISOString();
  const metadataSnapshot = resolveMetadataSnapshot(metadataConfig, profile);
  const gitCommitHash = getGitCommitHash();

  // --- Resolve output directories ---
  let manifestDir;
  let checksumDir;
  if (outputArg) {
    const outBase = path.resolve(outputArg.split("=")[1]);
    manifestDir   = path.join(outBase, "manifests");
    checksumDir   = path.join(outBase, "checksums");
  } else {
    manifestDir = resolveReleaseDir(identity.semanticVersion, profile, releasesDir, "manifests");
    checksumDir = resolveReleaseDir(identity.semanticVersion, profile, releasesDir, "checksums");
  }

  ensureDir(manifestDir);
  ensureDir(checksumDir);

  // --- Build manifest ---
  const manifest = {
    manifestSchemaVersion:      config.manifestSchemaVersion      || "1.0",
    attributionStrategyVersion: config.attributionStrategyVersion || "1.0",

    releaseId:            identity.releaseId,
    semanticVersion:      identity.semanticVersion,
    buildNumber:          identity.buildNumber,
    exportProfile:        identity.exportProfile,
    releaseChannel:       identity.releaseChannel,
    exportTimestamp:      timestamp,

    sourceChecksum:       { sha256: sourceHash },
    outputChecksum:       { sha256: outputHash },
    outputFile:           path.basename(inputFile),
    outputFileSizeBytes:  pdfStats.size,
    pageCount:            pageCount,
    // Null when git is unavailable or not a repository checkout.
    gitCommitHash,
    rendererVersion: getRendererVersion(),

    pageRange: {
      startPage: typeof exportConfig.startPage === "number" ? exportConfig.startPage : 1,
      endPage: typeof exportConfig.endPage === "number" ? exportConfig.endPage : null,
      maxPages: typeof exportConfig.maxPages === "number" ? exportConfig.maxPages : null,
    },
    exportSettings: {
      url: exportConfig.url || "http://localhost:5500",
      chunkSize: exportConfig.chunkSize ?? 10,
      optimize: exportConfig.optimize !== false,
      optimizeQuality: exportConfig.optimizeQuality ?? null,
      bakedArt: exportConfig.bakedArt === true,
      bakeDpi: exportConfig.bakeDpi ?? null,
      bakeFormat: exportConfig.bakeFormat || null,
      layoutSizeIn: exportConfig.layoutSizeIn || null,
      trimSizeIn: exportConfig.trimSizeIn || null,
      trimBleedIn: exportConfig.trimBleedIn || null,
      applyTrimScaling: exportConfig.applyTrimScaling !== false,
      outputDir: exportConfig.outputDir || "exports",
      outputFile: exportConfig.outputFile || "book.pdf",
    },

    attributionLayersConfigured: identity.enabledLayers,
    attributionEmbeddedAt:       null,
    effectiveMetadata: metadataSnapshot,

    metadataSnapshot: {
      projectCode:   identity.projectCode,
      version:       identity.semanticVersion,
      profile:       identity.exportProfile,
      channel:       identity.releaseChannel,
      ownerName:     identity.attribution.ownerName        || "",
      projectName:   identity.attribution.projectName      || "",
      copyright:     identity.attribution.ownershipStatement || "",
    },

    pipelineToolVersions: getToolVersions(),
    provenanceSeed:       identity.provenanceSeed,
    validationStatus:     "pending",
    lastValidated:        null,
  };

  // --- Write manifest ---
  const manifestFile = path.join(manifestDir, "release-manifest.json");
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log(`Manifest:  ${path.relative(process.cwd(), manifestFile)}`);

  // --- Write human-readable summary ---
  const summaryFile = writeSummaryFile(manifest, manifestDir);
  console.log(`Summary:   ${path.relative(process.cwd(), summaryFile)}`);

  // --- Write checksum file ---
  const checksumFileName = `${path.basename(inputFile, ".pdf")}.sha256`;
  const checksumFile = path.join(checksumDir, checksumFileName);
  fs.writeFileSync(checksumFile, `${outputHash}  ${path.basename(inputFile)}\n`, "utf8");
  console.log(`Checksum:  ${path.relative(process.cwd(), checksumFile)}`);

  // --- Summary ---
  console.log(`\nRelease:   ${identity.releaseId}`);
  console.log(`Profile:   ${identity.exportProfile} (${identity.profileLabel})`);
  console.log(`Channel:   ${identity.releaseChannel}`);
  console.log(`Provenance seed: ${identity.provenanceSeed}`);
  console.log(`SHA-256:   ${outputHash}`);
  if (pageCount !== null) console.log(`Pages:     ${pageCount}`);
  console.log(`File size: ${(pdfStats.size / 1024 / 1024).toFixed(2)} MB`);
})();
