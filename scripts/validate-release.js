/**
 * validate-release.js
 *
 * CLI validation and inspection tooling for Backcountry Cookbook release artifacts.
 *
 * Commands:
 *   validate    Full release validation: PDF exists, manifest present,
 *               checksum consistent, release ID consistent, PDF metadata present
 *   inspect     Display the contents of a release manifest in readable form
 *   verify      Inspect PDF metadata to confirm attribution fields are present
 *
 * Usage:
 *   node scripts/validate-release.js validate [options]
 *   node scripts/validate-release.js inspect  [options]
 *   node scripts/validate-release.js verify   [options]
 *
 * Options:
 *   --profile=<name>     Export profile (default: digital)
 *   --input=<path>       PDF file to validate (default: from export config)
 *   --manifest=<path>    Manifest JSON to validate against (default: standard location)
 *
 * Exit codes:
 *   0  All checks passed (or inspect/verify ran successfully)
 *   1  One or more validation failures
 */

"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { PDFDocument } = require("pdf-lib");

const {
  resolveReleaseIdentity,
  resolveReleaseDir,
  loadReleaseConfig,
  writeSummaryFile,
} = require("./release-identity");

const EXPORT_CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function computeSHA256File(filePath) {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function loadJSON(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(`Could not parse ${label}: ${err.message}`);
  }
}

function loadExportConfig() {
  try {
    return JSON.parse(fs.readFileSync(EXPORT_CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

function resolvePdfPath(args) {
  const inputArg = args.find((a) => a.startsWith("--input="));
  if (inputArg) return path.resolve(inputArg.split("=")[1]);
  const exportConfig = loadExportConfig();
  const exportDir    = path.join(process.cwd(), exportConfig.outputDir || "exports");
  const exportFile   = exportConfig.outputFile || "book.pdf";
  return path.join(exportDir, exportFile);
}

function resolveManifestPath(args, profile, releasesDir, version) {
  const manifestArg = args.find((a) => a.startsWith("--manifest="));
  if (manifestArg) return path.resolve(manifestArg.split("=")[1]);
  const dir = resolveReleaseDir(version, profile, releasesDir, "manifests");
  return path.join(dir, "release-manifest.json");
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

/**
 * inspect: display manifest contents in human-readable form.
 */
async function cmdInspect(args) {
  const profileArg = args.find((a) => a.startsWith("--profile="));
  const profile    = profileArg ? profileArg.split("=")[1] : "digital";
  const config     = loadReleaseConfig();
  const releasesDir = path.resolve(process.cwd(), config.releasesDir || "releases");
  const identity   = resolveReleaseIdentity(profile);

  const manifestPath = resolveManifestPath(args, profile, releasesDir, identity.semanticVersion);

  if (!fs.existsSync(manifestPath)) {
    console.error(`Manifest not found: ${manifestPath}`);
    console.error("Run 'npm run release:manifest' to generate one.");
    process.exit(1);
  }

  const m = loadJSON(manifestPath, "release manifest");

  console.log("\n── Release Manifest ───────────────────────────────────────");
  console.log(`  File:          ${path.relative(process.cwd(), manifestPath)}`);
  console.log(`  Release ID:    ${m.releaseId}`);
  console.log(`  Version:       ${m.semanticVersion}`);
  console.log(`  Build:         ${m.buildNumber}`);
  console.log(`  Profile:       ${m.exportProfile}`);
  console.log(`  Channel:       ${m.releaseChannel}`);
  console.log(`  Timestamp:     ${m.exportTimestamp}`);
  console.log(`  Pages:         ${m.pageCount !== null && m.pageCount !== undefined ? m.pageCount : "(not recorded)"}`);
  console.log(`  File size:     ${m.outputFileSizeBytes
    ? (m.outputFileSizeBytes / 1024 / 1024).toFixed(2) + " MB"
    : "(not recorded)"}`);
  console.log(`  SHA-256:       ${m.outputChecksum?.sha256 || "(not recorded)"}`);
  console.log(`  Source SHA-256:${m.sourceChecksum?.sha256 ? " " + m.sourceChecksum.sha256 : " (not recorded)"}`);
  console.log(`  Provenance:    ${m.provenanceSeed}`);
  console.log(`  Attribution embedded: ${m.attributionEmbeddedAt || "(not yet embedded)"}`);
  console.log(`  Validation:    ${m.validationStatus}`);
  if (m.lastValidated) console.log(`  Last validated:${" " + m.lastValidated}`);

  if (m.attributionLayersConfigured) {
    console.log("  Attribution layers configured:");
    for (const [k, v] of Object.entries(m.attributionLayersConfigured)) {
      console.log(`    ${k}: ${v}`);
    }
  }

  if (m.pipelineToolVersions) {
    console.log("  Pipeline tool versions:");
    for (const [k, v] of Object.entries(m.pipelineToolVersions)) {
      console.log(`    ${k}: ${v}`);
    }
  }

  console.log("───────────────────────────────────────────────────────────\n");
}

/**
 * verify: inspect PDF metadata to confirm attribution fields are present.
 */
async function cmdVerify(args) {
  const profileArg = args.find((a) => a.startsWith("--profile="));
  const profile    = profileArg ? profileArg.split("=")[1] : "digital";
  const pdfPath    = resolvePdfPath(args);

  if (!fs.existsSync(pdfPath)) {
    console.error(`PDF not found: ${pdfPath}`);
    process.exit(1);
  }

  console.log(`\nVerifying: ${path.relative(process.cwd(), pdfPath)}`);

  const pdfBytes = fs.readFileSync(pdfPath);
  const pdfDoc   = await PDFDocument.load(pdfBytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const title    = pdfDoc.getTitle()    || "";
  const author   = pdfDoc.getAuthor()   || "";
  const subject  = pdfDoc.getSubject()  || "";
  const keywords = pdfDoc.getKeywords() || "";
  const creator  = pdfDoc.getCreator()  || "";
  const producer = pdfDoc.getProducer() || "";

  // Keywords may be NUL-delimited in the PDF Info dictionary
  const keywordList = keywords ? keywords.split("\0").filter(Boolean) : [];

  console.log("\n── PDF Metadata ────────────────────────────────────────────");
  console.log(`  Title:    ${title    || "(blank)"}`);
  console.log(`  Author:   ${author   || "(blank)"}`);
  console.log(`  Subject:  ${subject  || "(blank)"}`);
  console.log(`  Creator:  ${creator  || "(blank)"}`);
  console.log(`  Producer: ${producer || "(blank)"}`);
  if (keywordList.length > 0) {
    const preview = keywordList.slice(0, 5).join(", ");
    const more    = keywordList.length > 5 ? ` (+${keywordList.length - 5} more)` : "";
    console.log(`  Keywords: ${preview}${more}`);
  } else {
    console.log(`  Keywords: (blank)`);
  }
  console.log("────────────────────────────────────────────────────────────");

  if (profile === "print") {
    const metadataFields = [title, author, subject, keywords, creator, producer];
    if (metadataFields.every((value) => !value.trim())) {
      console.log("  [PASS] Print profile has no PDF Info metadata\n");
    } else {
      console.log("  [FAIL] Print profile contains PDF Info metadata\n");
    }
    return;
  }

  let warnings = 0;

  if (author) {
    console.log("  [PASS] Author metadata present");
  } else {
    console.log("  [WARN] Author metadata blank — run apply-pdf-metadata.js");
    warnings++;
  }

  if (title) {
    console.log("  [PASS] Title metadata present");
  } else {
    console.log("  [WARN] Title metadata blank");
    warnings++;
  }

  if (creator) {
    console.log("  [PASS] Creator metadata present");
  } else {
    console.log("  [WARN] Creator metadata blank");
    warnings++;
  }

  if (producer) {
    console.log("  [PASS] Producer metadata present");
  } else {
    console.log("  [WARN] Producer metadata blank");
    warnings++;
  }

  console.log(`\n  ${warnings === 0 ? "Attribution check: PASSED" : `Attribution check: ${warnings} warning(s)`}\n`);
}

/**
 * validate: full release validation pass.
 *
 * Checks:
 *   1. PDF file exists
 *   2. Manifest file exists and is parseable
 *   3. SHA-256 checksum matches manifest record
 *   4. Release ID in manifest matches current config identity
 *   5. Export profile in manifest matches --profile arg
 *   6. Attribution has been embedded (warning if not)
 *   7. PDF metadata: author present (required), title present (warning)
 *
 * Updates manifest validationStatus and writes release-summary.txt when done.
 */
async function cmdValidate(args) {
  const profileArg   = args.find((a) => a.startsWith("--profile="));
  const profile      = profileArg ? profileArg.split("=")[1] : "digital";
  const config       = loadReleaseConfig();
  const releasesDir  = path.resolve(process.cwd(), config.releasesDir || "releases");
  const identity     = resolveReleaseIdentity(profile);
  const pdfPath      = resolvePdfPath(args);
  const manifestPath = resolveManifestPath(args, profile, releasesDir, identity.semanticVersion);
  const manifestDir  = path.dirname(manifestPath);

  let passed = 0;
  let failed = 0;
  let warned = 0;

  function pass(label) {
    console.log(`  [PASS] ${label}`);
    passed++;
  }
  function fail(label, detail, fix) {
    console.log(`  [FAIL] ${label}${detail ? `: ${detail}` : ""}`);
    if (fix) console.log(`         → Fix: ${fix}`);
    failed++;
  }
  function warn(label, detail, fix) {
    console.log(`  [WARN] ${label}${detail ? `: ${detail}` : ""}`);
    if (fix) console.log(`         → Recommended: ${fix}`);
    warned++;
  }

  console.log("\n── Release Validation ──────────────────────────────────────");
  console.log(`  Release ID: ${identity.releaseId}`);
  console.log(`  Profile:    ${profile}`);
  console.log(`  PDF:        ${path.relative(process.cwd(), pdfPath)}`);
  console.log(`  Manifest:   ${path.relative(process.cwd(), manifestPath)}`);
  console.log("────────────────────────────────────────────────────────────\n");

  // 1. PDF existence
  if (fs.existsSync(pdfPath)) {
    const sizeMb = (fs.statSync(pdfPath).size / 1024 / 1024).toFixed(2);
    pass(`PDF file exists (${sizeMb} MB)`);
  } else {
    fail(
      "PDF file exists",
      `not found: ${path.relative(process.cwd(), pdfPath)}`,
      "npm run export:pdf"
    );
    console.log("\n  Cannot continue — PDF not found. Run the export pipeline first.\n");
    process.exit(1);
  }

  // 2. Manifest existence
  let manifest = null;
  if (fs.existsSync(manifestPath)) {
    pass("Manifest file exists");
    try {
      manifest = loadJSON(manifestPath, "release manifest");
    } catch (err) {
      fail("Manifest parseable", err.message, `Delete and re-run: npm run release:manifest -- --profile=${profile}`);
    }
  } else {
    fail(
      "Manifest file exists",
      "not found",
      `npm run release:manifest -- --profile=${profile}`
    );
  }

  // 3. Checksum consistency
  if (manifest) {
    const actualHash   = computeSHA256File(pdfPath);
    const expectedHash = manifest.outputChecksum?.sha256;
    if (!expectedHash) {
      warn(
        "Checksum present in manifest",
        "no checksum recorded",
        `Re-generate: npm run release:manifest -- --profile=${profile}`
      );
    } else if (actualHash === expectedHash) {
      pass("SHA-256 checksum consistent");
    } else {
      fail(
        "SHA-256 checksum consistent",
        "PDF content does not match manifest record",
        `If the PDF was intentionally re-exported, re-generate the manifest: npm run release:manifest -- --profile=${profile}`
      );
      console.log(`         Expected: ${expectedHash.slice(0, 32)}...`);
      console.log(`         Actual:   ${actualHash.slice(0, 32)}...`);
    }
  }

  // 4. Release ID consistency
  if (manifest) {
    if (manifest.releaseId === identity.releaseId) {
      pass("Release ID consistent");
    } else {
      fail(
        "Release ID consistent",
        "manifest was generated with a different build counter or version",
        `Re-generate: npm run release:manifest -- --profile=${profile}`
      );
      console.log(`         Manifest: ${manifest.releaseId}`);
      console.log(`         Config:   ${identity.releaseId}`);
    }
  }

  // 5. Export profile consistency
  if (manifest) {
    if (manifest.exportProfile === profile) {
      pass("Export profile consistent");
    } else {
      fail(
        "Export profile consistent",
        `manifest profile "${manifest.exportProfile}" does not match --profile=${profile}`,
        `Use --profile=${manifest.exportProfile} or re-generate manifest with --profile=${profile}`
      );
    }
  }

  // 6. Attribution embedded (never allowed for print exports)
  if (manifest) {
    if (profile === "print" && manifest.attributionEmbeddedAt) {
      fail(
        "Print PDF has no invisible attribution",
        "manifest records an invisible attribution layer",
        "Re-export with npm run export -- --profile=print"
      );
    } else if (profile === "print") {
      pass("Print PDF has no invisible attribution layer");
    } else if (manifest.attributionEmbeddedAt) {
      pass(`Attribution embedded (${manifest.attributionEmbeddedAt})`);
    } else {
      warn(
        "Attribution not yet embedded",
        "invisible text layer has not been applied to this PDF",
        `npm run release:embed -- --profile=${profile}`
      );
    }
  }

  // 7. PDF metadata
  try {
    const pdfBytes = fs.readFileSync(pdfPath);
    const pdfDoc   = await PDFDocument.load(pdfBytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const metadata = [
      pdfDoc.getTitle() || "",
      pdfDoc.getAuthor() || "",
      pdfDoc.getSubject() || "",
      pdfDoc.getKeywords() || "",
      pdfDoc.getCreator() || "",
      pdfDoc.getProducer() || "",
    ];

    if (profile === "print" && metadata.some((value) => value.trim())) {
      fail(
        "Print PDF metadata is absent",
        "one or more PDF Info fields are populated",
        "Re-export with npm run export -- --profile=print"
      );
    } else if (profile === "print") {
      pass("Print PDF metadata is absent");
    } else if (metadata[1]) {
      pass(`PDF author metadata present ("${metadata[1]}")`);
    } else {
      fail(
        "PDF author metadata present",
        "Author field is blank in PDF Info dictionary",
        `npm run apply:metadata:${profile}`
      );
    }
    if (metadata[0]) {
      pass("PDF title metadata present");
    } else {
      warn(
        "PDF title metadata blank",
        "Title field is empty",
        `npm run apply:metadata:${profile}`
      );
    }
  } catch (err) {
    fail("PDF metadata readable", err.message, "Verify the PDF is not corrupt");
  }

  // --- Summary ---
  console.log("\n── Summary ─────────────────────────────────────────────────");
  console.log(`  Passed:  ${passed}`);
  if (warned > 0) console.log(`  Warned:  ${warned}`);
  if (failed > 0) console.log(`  Failed:  ${failed}`);
  const statusLabel = failed === 0
    ? (warned > 0 ? "PASSED WITH WARNINGS" : "VALID")
    : "FAILED";
  console.log(`  Status:  ${statusLabel}`);
  console.log("────────────────────────────────────────────────────────────\n");

  // Update manifest validationStatus and write summary file
  if (manifest && fs.existsSync(manifestPath)) {
    try {
      manifest.validationStatus = failed === 0
        ? (warned > 0 ? "valid-with-warnings" : "valid")
        : "failed";
      manifest.lastValidated = new Date().toISOString();
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
      console.log(`Manifest updated: validationStatus = ${manifest.validationStatus}`);

      const summaryPath = writeSummaryFile(manifest, manifestDir);
      console.log(`Summary updated: ${path.relative(process.cwd(), summaryPath)}`);
    } catch (err) {
      console.warn(`Warning: Could not update manifest or summary: ${err.message}`);
    }
  }

  process.exit(failed > 0 ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

(async () => {
  const args    = process.argv.slice(2);
  const command = args[0];
  const cmdArgs = args.slice(1);

  switch (command) {
    case "validate": await cmdValidate(cmdArgs); break;
    case "inspect":  await cmdInspect(cmdArgs);  break;
    case "verify":   await cmdVerify(cmdArgs);   break;
    default:
      console.log("Usage: node scripts/validate-release.js <command> [options]");
      console.log("");
      console.log("Commands:");
      console.log("  validate  Full validation (PDF + manifest + checksum + metadata)");
      console.log("  inspect   Display manifest contents");
      console.log("  verify    Inspect PDF metadata for attribution fields");
      console.log("");
      console.log("Options:");
      console.log("  --profile=<name>     Export profile (default: digital)");
      console.log("  --input=<path>       PDF file to validate");
      console.log("  --manifest=<path>    Manifest JSON to validate against");
      process.exit(command ? 1 : 0);
  }
})();
