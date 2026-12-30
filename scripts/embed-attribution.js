/**
 * embed-attribution.js
 *
 * Embeds invisible attribution text into every page of an exported PDF.
 *
 * Attribution is written as zero-opacity text objects in each page's content
 * stream. The text is structurally present in the PDF (extractable by text
 * extraction tools) but renders as completely invisible to end users.
 * No visual quality is degraded. No rasterization is performed.
 *
 * Attribution content per page:
 *   - Release ID
 *   - Owner name and ownership statement
 *   - Provenance seed
 *   - Build and profile metadata
 *
 * After embedding, updates the release manifest (if found) to record the
 * attribution timestamp.
 *
 * Usage:
 *   node scripts/embed-attribution.js [options]
 *
 * Options:
 *   --profile=<name>    Export profile (default: digital)
 *   --input=<path>      Input PDF path (default: resolved from export config)
 *   --output=<path>     Output PDF path (default: in-place, overwrites input)
 *   --no-manifest-update  Skip updating the release manifest after embedding
 */

"use strict";

const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");
const fs = require("fs");
const path = require("path");

const {
  resolveReleaseIdentity,
  resolveReleaseDir,
  loadReleaseConfig,
} = require("./release-identity");

const EXPORT_CONFIG_FILE = path.join(__dirname, "..", "config", "export-pdf.config.json");

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function loadExportConfig() {
  try {
    return JSON.parse(fs.readFileSync(EXPORT_CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

// Write large byte arrays in chunks to avoid the 2 GB writeFileSync limit
function writeLargeFile(filePath, bytes) {
  const WRITE_CHUNK = 256 * 1024 * 1024; // 256 MB
  const fd = fs.openSync(filePath, "w");
  try {
    for (let i = 0; i < bytes.length; i += WRITE_CHUNK) {
      fs.writeSync(fd, bytes, i, Math.min(WRITE_CHUNK, bytes.length - i));
    }
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Attempt to update the release manifest's attributionEmbeddedAt timestamp.
 * Non-fatal — failure is logged but does not abort the attribution step.
 */
function updateManifestAttribution(version, profile, releasesDir, timestamp) {
  try {
    const manifestDir  = resolveReleaseDir(version, profile, releasesDir, "manifests");
    const manifestFile = path.join(manifestDir, "release-manifest.json");

    if (!fs.existsSync(manifestFile)) return;

    const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
    manifest.attributionEmbeddedAt = timestamp;
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n", "utf8");
    console.log(`Manifest updated: ${path.relative(process.cwd(), manifestFile)}`);
  } catch (err) {
    console.warn(`Warning: Could not update release manifest: ${err.message}`);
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
  const skipManifestUpdate = args.includes("--no-manifest-update");

  const profile  = profileArg ? profileArg.split("=")[1] : "digital";
  const identity = resolveReleaseIdentity(profile);
  const config   = loadReleaseConfig();
  const releasesDir = path.resolve(process.cwd(), config.releasesDir || "releases");

  if (identity.exportProfile === "print") {
    console.log("Invisible attribution is disabled for the print profile. Skipping.");
    process.exit(0);
  }

  // Check if this layer is enabled in config
  if (!identity.enabledLayers.invisibleText) {
    console.log("Invisible text attribution layer disabled in config (enabledAttributionLayers.invisibleText). Skipping.");
    process.exit(0);
  }

  // --- Resolve input PDF ---
  let inputFile;
  if (inputArg) {
    inputFile = path.resolve(inputArg.split("=")[1]);
  } else {
    const exportConfig = loadExportConfig();
    const exportDir    = path.join(process.cwd(), exportConfig.outputDir || "exports");
    const exportFile   = exportConfig.outputFile || "book.pdf";
    inputFile = path.join(exportDir, exportFile);
  }

  if (!fs.existsSync(inputFile)) {
    console.error(`Input PDF not found: ${inputFile}`);
    process.exit(1);
  }

  const outputFile = outputArg ? path.resolve(outputArg.split("=")[1]) : inputFile;

  // --- Load PDF ---
  console.log(`Reading:   ${path.relative(process.cwd(), inputFile)}`);
  const pdfBytes = fs.readFileSync(inputFile);
  const pdfDoc   = await PDFDocument.load(pdfBytes);

  // Embed Helvetica — a standard PDF font, no font data added to file size
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // --- Build attribution text lines ---
  // Each line is a separate drawText call so spacing is explicit.
  // Lines are ordered from most specific to most general for extraction readability.
  const { attribution } = identity;
  const attributionLines = [
    `Release: ${identity.releaseId}`,
    `Provenance: ${identity.provenanceSeed}`,
    `Build: ${identity.buildNumber}  Profile: ${identity.exportProfile}  Channel: ${identity.releaseChannel}`,
    `Owner: ${attribution.ownerName || ""}`,
    attribution.ownershipStatement || "",
    attribution.projectName || "",
  ].filter((line) => line.trim().length > 0);

  // --- Embed on every page ---
  const pages = pdfDoc.getPages();
  let pagesTagged = 0;

  for (const page of pages) {
    // Place attribution text at the very bottom of each page.
    // Font size 4pt keeps character footprint minimal in the content stream.
    // opacity: 0 makes the text visually transparent while keeping it in the
    // PDF structure (accessible to text extraction tools).
    let yPos = 4;
    for (const line of attributionLines) {
      page.drawText(line, {
        x:       4,
        y:       yPos,
        size:    4,
        font,
        color:   rgb(0, 0, 0),
        opacity: 0,
      });
      yPos += 5;
    }
    pagesTagged += 1;
  }

  // --- Save ---
  const modifiedBytes = await pdfDoc.save();
  writeLargeFile(outputFile, modifiedBytes);

  const finalSize = fs.statSync(outputFile).size;
  const embeddedAt = new Date().toISOString();

  console.log(`Embedded:  ${pagesTagged} pages tagged`);
  console.log(`Written:   ${path.relative(process.cwd(), outputFile)} (${(finalSize / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`Release:   ${identity.releaseId}`);
  console.log(`Provenance seed: ${identity.provenanceSeed}`);

  // --- Update manifest ---
  if (!skipManifestUpdate) {
    updateManifestAttribution(identity.semanticVersion, profile, releasesDir, embeddedAt);
  }
})();
