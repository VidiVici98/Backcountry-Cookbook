/**
 * release-identity.js
 *
 * Core release identity module for the Backcountry Cookbook publishing pipeline.
 *
 * Responsibilities:
 *   - Generate deterministic release IDs (e.g. UGBC-2026-0.9.1-digital-b0001)
 *   - Generate deterministic provenance seeds from release identity
 *   - Manage build counter persistence in config/release.json
 *   - Export shared utility functions used by all release pipeline scripts
 *
 * Release ID format:  {projectCode}-{year}-{version}-{profile}-b{buildNumber}
 * Example:            UGBC-2026-0.9.1-digital-b0001
 *
 * This module is intentionally stateless — it reads config on demand and
 * does not cache or modify global state outside of explicit counter writes.
 */

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const RELEASE_CONFIG_FILE = path.join(__dirname, "..", "config", "release.json");

// ---------------------------------------------------------------------------
// Config I/O
// ---------------------------------------------------------------------------

function loadReleaseConfig() {
  if (!fs.existsSync(RELEASE_CONFIG_FILE)) {
    throw new Error(`Release config not found: ${RELEASE_CONFIG_FILE}`);
  }
  try {
    return JSON.parse(fs.readFileSync(RELEASE_CONFIG_FILE, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse release config: ${err.message}`);
  }
}

function saveReleaseConfig(config) {
  // Write back preserving JSON structure, 2-space indent
  fs.writeFileSync(RELEASE_CONFIG_FILE, JSON.stringify(config, null, 2) + "\n", "utf8");
}

// ---------------------------------------------------------------------------
// Build number formatting
// ---------------------------------------------------------------------------

/**
 * Format a build number as a zero-padded 4-digit string.
 * e.g. 1 → "0001", 42 → "0042", 1000 → "1000"
 */
function formatBuildNumber(n) {
  return String(Math.max(1, Math.floor(Number(n) || 1))).padStart(4, "0");
}

// ---------------------------------------------------------------------------
// Release ID generation
// ---------------------------------------------------------------------------

/**
 * Build a deterministic, filesystem-safe release ID string.
 *
 * Format: {projectCode}-{year}-{version}-{profile}-b{buildNumber}
 *
 * @param {string} projectCode  - Short project code (e.g. "UGBC")
 * @param {string} version      - Semantic version string (e.g. "0.9.1")
 * @param {string} profile      - Export profile name (e.g. "digital")
 * @param {number|string} buildNumber - Build counter value
 * @param {number} [year]       - Publication year (defaults to current year)
 * @returns {string}
 */
function buildReleaseId(projectCode, version, profile, buildNumber, year) {
  const y = year || new Date().getFullYear();
  return `${projectCode}-${y}-${version}-${profile}-b${formatBuildNumber(buildNumber)}`;
}

// ---------------------------------------------------------------------------
// Provenance seed
// ---------------------------------------------------------------------------

/**
 * Generate a deterministic 16-character hex provenance seed from a release ID.
 *
 * Uses SHA-256 of the release ID string. The seed is deterministic — the same
 * release ID always produces the same seed. This allows the seed to be used
 * in manifests and validation without requiring external state.
 *
 * The seed is intentionally short (16 hex chars = 64 bits) for human readability
 * in manifests and reports. It is NOT a cryptographic security primitive.
 *
 * @param {string} releaseId
 * @returns {string} 16-character lowercase hex string
 */
function generateProvenanceSeed(releaseId) {
  return crypto.createHash("sha256").update(releaseId, "utf8").digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------------------
// Build counter management
// ---------------------------------------------------------------------------

/**
 * Read the current build counter from config without modifying it.
 *
 * @returns {number}
 */
function readBuildCounter() {
  const config = loadReleaseConfig();
  return config.buildCounter || 1;
}

/**
 * Increment the build counter in config/release.json and persist the change.
 *
 * Pass dryRun=true to preview the next value without writing it.
 *
 * @param {boolean} [dryRun=false]
 * @returns {number} The new (incremented) counter value
 */
function incrementBuildCounter(dryRun = false) {
  const config = loadReleaseConfig();
  const next = (config.buildCounter || 0) + 1;
  if (!dryRun) {
    config.buildCounter = next;
    saveReleaseConfig(config);
  }
  return next;
}

// ---------------------------------------------------------------------------
// Full identity resolution
// ---------------------------------------------------------------------------

/**
 * Resolve a complete release identity object for a given export profile.
 *
 * Returns a plain object with all fields needed by manifest generation,
 * attribution embedding, and validation tooling. Does not modify any files.
 *
 * @param {string} profile    - Export profile name (e.g. "digital", "print")
 * @param {object} [opts]     - Optional overrides
 * @param {string} [opts.version]      - Override semantic version
 * @param {number} [opts.buildNumber]  - Override build number (uses config value if omitted)
 * @param {number} [opts.year]         - Override year (uses current year if omitted)
 * @returns {object} Release identity record
 */
function resolveReleaseIdentity(profile, opts = {}) {
  const config = loadReleaseConfig();

  const version     = opts.version     || config.currentVersion || "0.0.1";
  const buildNumber = (opts.buildNumber !== undefined && opts.buildNumber !== null)
    ? opts.buildNumber
    : (config.buildCounter || 1);
  const year        = opts.year || new Date().getFullYear();

  const projectCode    = config.projectCode    || "UGBC";
  const releaseChannel = config.releaseChannel || "release";

  const releaseId      = buildReleaseId(projectCode, version, profile, buildNumber, year);
  const provenanceSeed = generateProvenanceSeed(releaseId);

  const profileConfig  = (config.exportProfiles || {})[profile] || {};
  const layers         = {
    ...(config.enabledAttributionLayers || {}),
    ...(profileConfig.enabledAttributionLayers || {}),
  };
  const visPolicy      = (config.visibilityPolicy || {})[profile]
    || (config.visibilityPolicy || {}).default
    || "invisible-only";

  return {
    releaseId,
    projectCode,
    semanticVersion: version,
    buildNumber: formatBuildNumber(buildNumber),
    exportProfile: profile,
    releaseChannel,
    year,
    provenanceSeed,
    profileLabel:    profileConfig.label       || profile,
    filenameTag:     profileConfig.filenameTag || profile,
    visibilityPolicy: visPolicy,
    enabledLayers:   layers,
    attribution:     config.attribution || {},
    releasesDir:     config.releasesDir || "releases",
  };
}

// ---------------------------------------------------------------------------
// Directory helpers
// ---------------------------------------------------------------------------

/**
 * Resolve the standard release output directory for a version + profile.
 *
 * Structure: {releasesDir}/v{version}/{profile}/{subdir}
 *
 * @param {string} version       - Semantic version (e.g. "0.9.1")
 * @param {string} profile       - Profile name (e.g. "digital")
 * @param {string} releasesDir   - Absolute path to releases root
 * @param {string} [subdir]      - Optional subdirectory (e.g. "manifests")
 * @returns {string} Absolute path
 */
function resolveReleaseDir(version, profile, releasesDir, subdir) {
  const base = path.join(releasesDir, `v${version}`, profile);
  return subdir ? path.join(base, subdir) : base;
}

/**
 * Ensure a directory exists, creating it recursively if necessary.
 *
 * @param {string} dirPath
 */
function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

// ---------------------------------------------------------------------------
// Release summary text generation
// ---------------------------------------------------------------------------

/**
 * Generate a human-readable release summary text from a manifest object.
 *
 * Suitable for writing to release-summary.txt alongside the manifest JSON.
 * Uses only data already present in the manifest — no file I/O, no config reads.
 *
 * @param {object} manifest - A parsed release-manifest.json object
 * @returns {string}
 */
function generateSummaryText(manifest) {
  const SEP  = "═".repeat(62);
  const LINE = "─".repeat(62);
  const L    = [];

  const pad = (label, value) => {
    const labelWidth = 22;
    return `  ${label.padEnd(labelWidth)}${value}`;
  };

  L.push(SEP);
  L.push("  BACKCOUNTRY COOKBOOK — RELEASE SUMMARY");
  L.push(SEP);
  L.push("");
  L.push(pad("Release ID:",    manifest.releaseId      || "(unknown)"));
  L.push(pad("Version:",       manifest.semanticVersion || "(unknown)"));
  L.push(pad("Profile:",       manifest.exportProfile   || "(unknown)"));
  L.push(pad("Channel:",       manifest.releaseChannel  || "(unknown)"));
  L.push(pad("Build:",         manifest.buildNumber     || "(unknown)"));
  L.push(pad("Generated:",     manifest.exportTimestamp || "(unknown)"));
  if (manifest.manifestSchemaVersion) {
    L.push(pad("Manifest schema:", manifest.manifestSchemaVersion));
  }
  L.push("");
  L.push(LINE);
  L.push("  ARTIFACT");
  L.push(LINE);
  L.push("");
  L.push(pad("Output file:", manifest.outputFile || "(unknown)"));
  if (manifest.outputFileSizeBytes) {
    L.push(pad("File size:", (manifest.outputFileSizeBytes / 1024 / 1024).toFixed(2) + " MB"));
  }
  if (manifest.pageCount !== null && manifest.pageCount !== undefined) {
    L.push(pad("Page count:", String(manifest.pageCount)));
  }
  L.push(pad("SHA-256:",       manifest.outputChecksum?.sha256  || "(not recorded)"));
  L.push(pad("Source SHA-256:", manifest.sourceChecksum?.sha256 || "(not recorded)"));
  L.push("");
  L.push(LINE);
  L.push("  ATTRIBUTION");
  L.push(LINE);
  L.push("");
  L.push(pad("Owner:",      manifest.metadataSnapshot?.ownerName || "(unknown)"));
  L.push(pad("Copyright:",  manifest.metadataSnapshot?.copyright || "(unknown)"));
  L.push(pad("Provenance:", manifest.provenanceSeed || "(unknown)"));
  L.push(pad("Embedded at:", manifest.attributionEmbeddedAt || "(not yet embedded)"));
  L.push("");
  if (manifest.attributionLayersConfigured) {
    L.push("  Attribution layers:");
    for (const [k, v] of Object.entries(manifest.attributionLayersConfigured)) {
      L.push(`    ${k}: ${v ? "enabled" : "disabled"}`);
    }
    L.push("");
  }
  L.push(LINE);
  L.push("  VALIDATION");
  L.push(LINE);
  L.push("");
  L.push(pad("Status:",       manifest.validationStatus || "pending"));
  if (manifest.lastValidated) {
    L.push(pad("Last checked:", manifest.lastValidated));
  }
  L.push("");
  L.push(SEP);
  L.push("");

  return L.join("\n");
}

/**
 * Write release-summary.txt to the given directory alongside release-manifest.json.
 *
 * @param {object} manifest    - Parsed manifest object
 * @param {string} manifestDir - Absolute path to the manifests directory
 * @returns {string} Absolute path to the written summary file
 */
function writeSummaryFile(manifest, manifestDir) {
  ensureDir(manifestDir);
  const summaryPath = path.join(manifestDir, "release-summary.txt");
  fs.writeFileSync(summaryPath, generateSummaryText(manifest), "utf8");
  return summaryPath;
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

module.exports = {
  loadReleaseConfig,
  saveReleaseConfig,
  formatBuildNumber,
  buildReleaseId,
  generateProvenanceSeed,
  readBuildCounter,
  incrementBuildCounter,
  resolveReleaseIdentity,
  resolveReleaseDir,
  ensureDir,
  generateSummaryText,
  writeSummaryFile,
};
